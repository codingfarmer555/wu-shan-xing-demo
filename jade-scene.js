(() => {
  "use strict";

  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const colors = {
    flight: 0xd7f4d5, sword: 0xaee9cc, earth: 0xe2ac61, thunder: 0xbcdeff,
    blood: 0xff7664, line: 0xffe3aa, void: 0xc8a8f7,
  };
  const sunHeading = [-.58, .67, -.46];
  const inkDensity = [.76, .93, 1.14];
  const skyShader = {
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: `
      uniform vec3 sun;
      uniform float veil;
      varying vec3 ray;

      float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 b = f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),b.x),mix(hash(i+vec2(0,1)),hash(i+1.),b.x),b.y);
      }
      void main() {
        vec3 d = normalize(ray);
        vec3 c = mix(vec3(.79,.89,.90), vec3(.16,.50,.72), pow(max(0.,d.y), .60));
        c = mix(c, vec3(.28,.34,.38), 1. - smoothstep(-.65,-.06,d.y));
        float disc = dot(d, sun);
        c += vec3(.26,.18,.075)*pow(max(disc,0.),48.);
        c = mix(c,vec3(1.,.96,.81),smoothstep(.99945,.99978,disc));
        vec2 cloud = d.xz * (4.3 / max(.13, d.y+.2));
        float vapor = noise(cloud)*.55+noise(cloud*2.07)*.27+noise(cloud*4.31)*.12+noise(cloud*8.17)*.06;
        vapor = smoothstep(.49,.71,vapor)*smoothstep(.012,.16,d.y);
        c = mix(c,vec3(.96,.97,.94),vapor*.82);
        c = mix(c, c*vec3(.49,.45,.72) + vec3(.08,.065,.145), veil);
        gl_FragColor = vec4(c,1.);
      }
    `,
  };

  const inkSkyFragment = `
    uniform vec3 sun;
    uniform float veil;
    varying vec3 ray;
    void main() {
      vec3 d = normalize(ray);
      float altitude = pow(max(d.y, 0.), .68);
      vec3 paper = mix(vec3(.91,.92,.83), vec3(.60,.76,.77), altitude);
      paper = mix(paper, vec3(.74,.82,.75), smoothstep(.0,.88,-d.y));
      float light = max(dot(d, sun), 0.);
      paper += vec3(.08,.049,.015)*pow(light, 55.);
      paper = mix(paper, vec3(.99,.91,.69), smoothstep(.99910,.9994,light));
      float grain = fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.547);
      paper += (grain - .5) * .009;
      gl_FragColor = vec4(mix(paper, paper*vec3(.49,.45,.72)+vec3(.08,.06,.13), veil), 1.);
    }
  `;

  function createInkResolution() {
    let level = inkDensity.length - 1;
    let frameTime = 1 / 60;
    let slowTime = 0;
    let recovery = 0;
    return (quality, dt) => {
      if (quality === 1) return 1.45;
      if (quality === 2) return inkDensity[0];
      frameTime += (Math.min(dt, .065) - frameTime) * .075;
      slowTime = frameTime > .023 ? slowTime + dt : 0;
      recovery = frameTime < .0178 ? recovery + dt : 0;
      if (slowTime > .66 && level > 0) {
        level -= 1;
        slowTime = recovery = 0;
      } else if (recovery > 3 && level < inkDensity.length - 1) {
        level += 1;
        slowTime = recovery = 0;
      }
      return inkDensity[level];
    };
  }

  function makeRenderer(THREE, canvas, opaque = true) {
    const context = canvas.getContext("webgl2", {
      antialias: true, alpha: !opaque, powerPreference: "high-performance",
    });
    if (!context) return null;
    const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: !opaque, antialias: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.13;
    return renderer;
  }

  function fit(renderer, camera, maxDensity) {
    const canvas = renderer.domElement;
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    const density = Math.min(maxDensity, window.devicePixelRatio || 1);
    if (renderer.getPixelRatio() !== density) renderer.setPixelRatio(density);
    if (canvas.width !== Math.floor(width * density) || canvas.height !== Math.floor(height * density)) {
      renderer.setSize(width, height, false);
    }
    camera.aspect = width / height;
    return { width, height };
  }

  function addLighting(THREE, scene) {
    const hemisphere = new THREE.HemisphereLight(0xe8f1ec, 0x697a4d, 2.24);
    const sun = new THREE.DirectionalLight(0xffe7bc, 2.48);
    const fill = new THREE.DirectionalLight(0xb9dcfa, .47);
    sun.position.set(...sunHeading).multiplyScalar(120);
    fill.position.set(3, 5, 8);
    scene.add(hemisphere, sun, sun.target, fill);
    return { hemisphere, sun };
  }

  function enableShadows(THREE, renderer, sun, size) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(1024);
    const camera = sun.shadow.camera;
    Object.assign(camera, { left: -size, right: size, top: size, bottom: -size, near: 89, far: 153 });
    camera.updateProjectionMatrix();
    sun.shadow.bias = -.00026;
    sun.shadow.normalBias = .024;
    sun.shadow.radius = 2.3;
  }

  function makeSky(THREE, scene, ink = false) {
    const material = new THREE.ShaderMaterial({
      ...skyShader,
      fragmentShader: ink ? inkSkyFragment : skyShader.fragmentShader,
      uniforms: { sun: { value: new THREE.Vector3(...sunHeading).normalize() }, veil: { value: 0 } },
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 28, 16), material);
    sky.frustumCulled = false;
    sky.renderOrder = -1000;
    scene.add(sky);
    return sky;
  }

  function makeGroundShadow(THREE, scene) {
    const material = new THREE.ShaderMaterial({
      uniforms: { strength: { value: .3 } }, transparent: true, depthWrite: false,
      vertexShader: `varying vec2 point; void main() { point = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `uniform float strength; varying vec2 point;
        void main() { float a = 1.-smoothstep(0.,.49,length(point-.5)); gl_FragColor = vec4(.14,.23,.18,a*strength); }`,
    });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.1), material);
    shadow.rotation.x = -Math.PI / 2;
    scene.add(shadow);
    return shadow;
  }

  function makeInkWake(THREE, scene, length) {
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(new Float32Array(length * 6), 3).setUsage(THREE.DynamicDrawUsage);
    const distances = new THREE.BufferAttribute(new Float32Array(length * 4), 2).setUsage(THREE.DynamicDrawUsage);
    const indices = [];
    for (let i = 0; i < length - 1; i += 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geometry.setIndex(indices);
    geometry.setAttribute("position", position);
    geometry.setAttribute("uv", distances);
    const material = new THREE.ShaderMaterial({
      uniforms: { pigment: { value: new THREE.Color(0xeff8df) }, strength: { value: 0 } },
      side: THREE.DoubleSide, transparent: true, depthWrite: false,
      vertexShader: `varying vec2 ink; void main() { ink = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `uniform vec3 pigment; uniform float strength; varying vec2 ink;
        void main() { float edge = abs(ink.x * 2. - 1.); float fall = 1. - ink.y;
          float body = pow(1. - edge, 1.65); float tip = smoothstep(0., .13, ink.y);
          gl_FragColor = vec4(pigment, strength * (body*.74+pow(body,5.)*.26) * fall*fall * tip);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    const side = new THREE.Vector3();
    const look = new THREE.Vector3();
    const point = new THREE.Vector3();
    const direction = new THREE.Vector3();
    function update(samples, x, y, z, camera, mode, color, rush) {
      mesh.visible = samples.length > 1;
      if (!mesh.visible) return;
      const width = (mode === "blood" ? .67 : mode === "line" ? .26 : .42) * (1 + rush * .85);
      material.uniforms.pigment.value.set(color);
      material.uniforms.strength.value = .64 + rush * .33;
      let px = x, py = y, pz = z;
      for (let i = 0; i <= samples.length; i += 1) {
        const [sx, sy, sz] = samples[i ? i - 1 : 0];
        if (i) point.set(sx, sy, sz);
        else point.set(x, y, z);
        direction.set(i ? px - sx : x - sx, i ? py - sy : y - sy, i ? pz - sz : z - sz);
        if (direction.lengthSq() < 1e-6) direction.set(0, 0, 1);
        look.subVectors(camera.position, point);
        side.crossVectors(direction, look).normalize();
        const t = i / samples.length;
        side.multiplyScalar(width * (1 - t * .76));
        position.setXYZ(i * 2, point.x - side.x, point.y - side.y, point.z - side.z);
        position.setXYZ(i * 2 + 1, point.x + side.x, point.y + side.y, point.z + side.z);
        distances.setXY(i * 2, 0, t);
        distances.setXY(i * 2 + 1, 1, t);
        px = point.x; py = point.y; pz = point.z;
      }
      geometry.setDrawRange(0, samples.length * 6);
      position.needsUpdate = distances.needsUpdate = true;
    }
    return { update, hide() { mesh.visible = false; } };
  }

  function makeEffects(THREE, scene, ink = false) {
    const trailLength = 26;
    const sampleInterval = .026;
    const streakCount = ink ? 20 : 36;
    const wake = ink ? makeInkWake(THREE, scene, trailLength) : makeThinWake(THREE, scene, trailLength);

    const streakGeometry = new THREE.BufferGeometry();
    const streakPosition = new THREE.BufferAttribute(new Float32Array(streakCount * 6), 3).setUsage(THREE.DynamicDrawUsage);
    streakGeometry.setAttribute("position", streakPosition);
    const streakMaterial = new THREE.LineBasicMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    });
    const streaks = new THREE.LineSegments(streakGeometry, streakMaterial);
    const lanes = Array.from({ length: streakCount }, (_, i) => {
      const angle = i * 2.39996322973;
      const radius = 4.2 + ((i * 59) % 89) * .19;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius, ((i * 29) % 41) / 41];
    });
    streaks.frustumCulled = false;
    streaks.visible = false;
    scene.add(streaks);

    const rippleMaterial = new THREE.MeshBasicMaterial({
      color: 0xd5f5c4, transparent: true, side: THREE.DoubleSide, depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ripple = new THREE.Mesh(new THREE.RingGeometry(.88, 1, 60), rippleMaterial);
    ripple.rotation.x = -Math.PI / 2;
    ripple.visible = false;
    scene.add(ripple);
    const echoMaterial = new THREE.MeshBasicMaterial({ color: 0xffdcac, transparent: true, opacity: .55, depthWrite: false });
    const echo = new THREE.Mesh(new THREE.OctahedronGeometry(.42), echoMaterial);
    echo.visible = false;
    scene.add(echo);
    const burrow = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({
      color: 0xa68650, roughness: .96, flatShading: true,
    }));
    burrow.visible = false;
    scene.add(burrow);

    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    const forward = new THREE.Vector3();
    const point = new THREE.Vector3();
    const samples = [];
    let serial = -1;
    let lastMode;
    let arrival = 0;
    let sample = 0;
    let stream = 0;

    function update(state, camera, dt, reduced, rush, groundOffset) {
      const mode = state.realm === "void" ? "void" : state.mode;
      const color = colors[mode] || colors.flight;
      const trailHeight = (mode === "earth" ? .16 : state.y + .76) + groundOffset;
      if (state.serial !== serial || mode !== lastMode) {
        samples.length = 0;
        sample = 0;
        if (state.serial !== serial && state.event?.kind === "success" && ["blink", "portal", "void"].includes(state.event.id)) {
          arrival = 1;
          ripple.position.set(state.x, Math.max(state.y, 0) + groundOffset + .12, -state.z);
          rippleMaterial.color.set(state.event.id === "void" ? colors.void : 0xfce2aa);
        }
        serial = state.serial;
        lastMode = mode;
      }
      ripple.visible = arrival > 0 && !reduced;
      rippleMaterial.opacity = arrival * .85;
      ripple.scale.setScalar(1 + (1 - arrival) * 8);
      arrival = Math.max(0, arrival - dt * 2.45);
      echo.visible = state.realm === "void";
      echo.position.set(state.realPosition.x, Math.max(0, state.realPosition.y) + 1.4, -state.realPosition.z);
      echo.rotation.y += dt;
      burrow.visible = mode === "earth";
      burrow.position.set(state.x, groundOffset + .01, -state.z);
      burrow.scale.set(1.34, .22, .81);
      burrow.rotation.y = -state.yaw;

      const trailVisible = !reduced && Boolean(colors[mode]) && state.speed > 22;
      streaks.visible = !reduced && rush > .12;
      if (trailVisible) {
        sample += dt;
        if (sample >= sampleInterval || samples.length === 0) {
          sample %= sampleInterval;
          samples.unshift([state.x, trailHeight, -state.z]);
          if (samples.length > trailLength - 1) samples.pop();
        }
        wake.update(samples, state.x, trailHeight, -state.z, camera, mode, color, rush);
      } else {
        samples.length = 0;
        wake.hide();
      }
      if (!streaks.visible) return;
      stream = (stream + dt * (state.speed / 242 + .25)) % 1;
      camera.updateMatrixWorld();
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      camera.getWorldDirection(forward);
      lanes.forEach(([x, y, shift], i) => {
        const depth = 3.8 + ((shift + 1 - stream) % 1) * 64;
        point.copy(camera.position).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(forward, depth);
        streakPosition.setXYZ(i * 2, point.x, point.y, point.z);
        point.addScaledVector(forward, .65 + rush * Math.min(28, 3 + state.speed / 110));
        streakPosition.setXYZ(i * 2 + 1, point.x, point.y, point.z);
      });
      streakPosition.needsUpdate = true;
      streakMaterial.color.set(color);
      streakMaterial.opacity = rush * (ink ? .34 : .51);
    }
    return { update };
  }

  function makeThinWake(THREE, scene, length) {
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(new Float32Array(length * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", position);
    const material = new THREE.LineBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const line = new THREE.Line(geometry, material);
    line.frustumCulled = false;
    line.visible = false;
    scene.add(line);
    return {
      update(samples, x, y, z, _camera, _mode, color, rush) {
        line.visible = true;
        position.setXYZ(0, x, y, z);
        samples.forEach(([sx, sy, sz], i) => position.setXYZ(i + 1, sx, sy, sz));
        geometry.setDrawRange(0, samples.length + 1);
        position.needsUpdate = true;
        material.color.set(color);
        material.opacity = .34 + rush * .53;
      },
      hide() { line.visible = false; },
    };
  }

  function create(canvas) {
    const { THREE, WuCamera, WuMotion, WuJadeWorld, WuJadeHero } = window;
    const originalRequested = new URLSearchParams(window.location?.search || "").get("scene") === "original";
    const ink = Boolean(window.WuInkWorld && !window.WenjinLoad && !originalRequested);
    const worldBuilder = ink ? window.WuInkWorld : WuJadeWorld;
    if (!THREE || !worldBuilder || !WuJadeHero) return null;
    const renderer = makeRenderer(THREE, canvas);
    if (!renderer) return null;
    try {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(51, 1, .11, 96000);
      const cameraRig = WuCamera.create(WuMotion.BOUNDS, WuMotion.OBSTACLES);
      const dayMist = new THREE.Color(ink ? 0xcddcd0 : 0xc1e0e4);
      const voidMist = new THREE.Color(0x766a9d);
      scene.fog = new THREE.FogExp2(dayMist, .0016);
      const lighting = addLighting(THREE, scene);
      if (!ink) enableShadows(THREE, renderer, lighting.sun, 19);
      const world = worldBuilder.create(THREE, scene, WuMotion);
      const sky = makeSky(THREE, scene, ink);
      const hero = WuJadeHero.create(THREE, scene);
      const effects = makeEffects(THREE, scene, ink);
      const contactShadow = ink ? makeGroundShadow(THREE, scene) : null;
      const findDensity = ink ? createInkResolution() : null;
      const look = new THREE.Vector3();
      let rush = 0;
      let veil = 0;
      let groundOffset = 0;
      let lastSerial = -1;

      function render(state, dt, options = {}) {
        const pixelCap = findDensity ? findDensity(options.graphicsQuality, dt) : (options.graphicsQuality === 2 ? .8 : 1.55);
        const { width, height } = fit(renderer, camera, pixelCap);
        const review = window.WenjinCorner?.view;
        const target = Math.sqrt(clamp((state.speed - 24) / 1720, 0, 1));
        rush = options.reducedMotion ? 0 : rush + (target - rush) * -Math.expm1(-dt * 7);
        const pose = cameraRig.update(state, width, height, rush, dt, options);
        const terrainAt = world.heightAt;
        const groundTarget = (terrainAt?.(state.x, state.z) ?? 0) * (1 - clamp(state.y / 20, 0, 1));
        const relocated = state.serial !== lastSerial && state.event?.kind === "success" &&
          ["reset", "blink", "portal", "void"].includes(state.event.id);
        groundOffset = relocated || lastSerial < 0 ? groundTarget : groundOffset + (groundTarget - groundOffset) * -Math.expm1(-dt * 19);
        lastSerial = state.serial;
        const cameraRoom = (terrainAt?.(pose.x, pose.z) ?? 0) + .24;
        camera.position.set(pose.x, Math.max(pose.y + groundOffset, cameraRoom), -pose.z);
        look.set(state.x, pose.focusY + groundOffset, -state.z);
        camera.lookAt(look);
        camera.fov = 2 * Math.atan(height / (2 * pose.focal)) * 180 / Math.PI;
        const crop = (window.WuCamera.CROP_Y - .5) * height;
        const leadRoom = width / height > 1.3 ? width * .04 : 0;
        camera.setViewOffset(width, height, leadRoom, -crop, width, height);
        if (review) {
          camera.position.set(review.eye[0], review.eye[2], -review.eye[1]);
          look.set(review.target[0], review.target[2], -review.target[1]);
          camera.lookAt(look);
          camera.fov = 2 * Math.atan(12 / review.lens) * 180 / Math.PI;
          camera.clearViewOffset();
        }

        veil += (Number(state.realm === "void") - veil) * -Math.expm1(-dt * 10);
        scene.fog.color.copy(dayMist).lerp(voidMist, veil);
        scene.fog.density = (ink ? .00084 : .0016) / (1 + clamp(state.y, 0, 12000) * .0024);
        lighting.hemisphere.intensity = 2.24 - .60 * veil;
        lighting.sun.intensity = 2.48 - 1.20 * veil;
        lighting.sun.shadow.autoUpdate = !ink && (Boolean(review) || state.y < 25);
        if (lighting.sun.shadow.autoUpdate) {
          if (review) lighting.sun.target.position.set(16, 0, -29);
          else lighting.sun.target.position.set(Math.round(state.x * 2) / 2, Math.round(groundOffset * 2) / 2, -Math.round(state.z * 2) / 2);
          lighting.sun.position.set(...sunHeading).multiplyScalar(120).add(lighting.sun.target.position);
        }
        sky.material.uniforms.veil.value = veil;
        world.update(state, options.reducedMotion ? 0 : dt, { lowPower: pixelCap <= inkDensity[0] });
        if (contactShadow) {
          contactShadow.visible = state.y < 4 && state.mode !== "earth" && state.realm !== "void";
          contactShadow.position.set(state.x, (terrainAt?.(state.x, state.z) ?? 0) + .035, -state.z);
          contactShadow.material.uniforms.strength.value = .42 * (1 - clamp(state.y / 4, 0, 1));
        }
        hero.update(state, dt, { ...options, groundOffset, hideAvatar: Boolean(review) });
        effects.update(state, camera, dt, options.reducedMotion || Boolean(review), rush, groundOffset);
        renderer.render(scene, camera);
      }

      function diagnostics() {
        const { calls, triangles } = renderer.info.render;
        return { calls, triangles, width: canvas.width, height: canvas.height, shadows: renderer.shadowMap.enabled };
      }

      return { render, diagnostics, style: ink ? "ink" : "original" };
    } catch (error) {
      renderer.dispose();
      throw error;
    }
  }

  function createPortrait(canvas) {
    const { THREE, WuMotion, WuJadeHero } = window;
    if (!THREE || !WuJadeHero) return null;
    const renderer = makeRenderer(THREE, canvas, false);
    if (!renderer) return null;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, .1, 35);
    const hero = WuJadeHero.create(THREE, scene);
    const { sun } = addLighting(THREE, scene);
    enableShadows(THREE, renderer, sun, 2.2);
    const base = new THREE.Mesh(new THREE.CircleGeometry(1.23, 64), new THREE.MeshStandardMaterial({ color: 0x756b50, roughness: .93 }));
    base.position.y = -.024;
    base.rotation.x = -Math.PI / 2;
    base.receiveShadow = true;
    scene.add(base);
    const state = WuMotion.create();

    function render(dt, options, angle) {
      fit(renderer, camera, 1.6);
      const radius = 4.6 / Math.min(1, camera.aspect + .12);
      camera.position.set(Math.sin(angle) * radius, 1.30, -Math.cos(angle) * radius);
      camera.lookAt(0, .95, 0);
      camera.updateProjectionMatrix();
      hero.update(state, dt, options);
      renderer.render(scene, camera);
    }
    return { render };
  }

  window.WuJadeScene = { create, createPortrait };
})();
