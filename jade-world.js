(() => {
  "use strict";

  const TAU = Math.PI * 2;
  const TEA_X = 18.4;
  const TEA_Z = 31.8;
  const TERRACES = [[35, 58, 26, 12], [53, 92, 32, 13], [-28, 59, 17, 8], [78, 121, 22, 9]];
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const smooth = (low, high, value) => {
    const t = clamp((value - low) / (high - low), 0, 1);
    return t * t * (3 - 2 * t);
  };

  function randomFrom(seed) {
    return () => {
      seed = Math.imul(seed, 1664525) + 1013904223 | 0;
      return (seed >>> 0) / 4294967296;
    };
  }

  function riverCenter(z) {
    return 8.6 + Math.sin(z * .041) * 4.25 + Math.sin(z * .013) * 2.1 - 48 * smooth(50, 304, z);
  }

  function riverWidth(z) {
    return 5.9 + 2.1 * smooth(27, 100, z) + .5 * Math.sin(z * .027);
  }

  function trailCenter(z) {
    return 1.25 * Math.sin(z * .042) + 1.6 * smooth(24, 90, z) * Math.sin(z * .019);
  }

  function valleyHeight(x, z) {
    const side = Math.abs(x - riverCenter(z));
    const width = riverWidth(z);
    const land = smooth(width - 1.9, width + 2.6, side);
    const broad = .38 * Math.sin(z * .071 + x * .062) + .28 * Math.sin(x * .147 - z * .04);
    const folds = smooth(20, 80, Math.abs(x)) * (1.9 + 1.6 * Math.cos(z * .018 - x * .034));
    const path = 1 - smooth(1.65, 4.65, Math.abs(x - trailCenter(z)));
    const inside = smooth(-147, -129, x) * (1 - smooth(154, 172, x)) *
      smooth(-58, -40, z) * (1 - smooth(408, 426, z));
    return mix(-.09, mix(mix(-1.28, .09 + broad + folds, land), -.045, path), inside);
  }

  function terraceContour(edge, fraction, step) {
    return edge + 3.5 * fraction * fraction + Math.sin(fraction * 4 + step * .28) * .91;
  }

  function reliefTexture(THREE, wood) {
    const size = 128;
    const relief = new Uint8Array(size * size);
    const random = randomFrom(wood ? 42481 : 85193);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const u = x / size;
        const v = y / size;
        const grain = u + .018 * Math.sin(TAU * (v + .36 * Math.sin(u * TAU))) + .009 * Math.sin(TAU * (2 * v + 3 * u));
        const fibers = .18 * Math.sin(TAU * (grain * 24)) + .13 * Math.sin(TAU * grain * 43) + .11 * Math.cos(TAU * (grain * 7 + v));
        const layers = .14 * Math.sin(TAU * (u * 3 + v * 5 + .35 * Math.sin(TAU * (v * 2 - u)))) +
          .12 * Math.cos(TAU * (9 * u + 7 * v)) + .11 * Math.sin(TAU * (19 * u - 3 * v)) + .07 * Math.cos(TAU * (31 * u + 27 * v));
        relief[x + y * size] = Math.round(clamp(.5 + (wood ? fibers : layers) + (random() - .5) * .094, 0, 1) * 255);
      }
    }
    const texture = new THREE.DataTexture(relief, size, size, THREE.RedFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
  }

  function create(THREE, scene, motion) {
    const root = new THREE.Group();
    root.name = "青绿行卷 · 问津河谷";
    scene.add(root);

    const color = (hex) => new THREE.Color(hex);
    const material = (hex, options = {}) => new THREE.MeshStandardMaterial({ color: hex, roughness: .86, ...options });
    const paleCloud = color("#e4f0e9");
    const woodRelief = reliefTexture(THREE, true);
    const stoneRelief = reliefTexture(THREE, false);
    const timber = material("#b08a57", { bumpMap: woodRelief, bumpScale: .039 });
    const darkTimber = material("#69472f", { bumpMap: woodRelief, bumpScale: .029 });
    const stone = material("#afbaa0", { bumpMap: stoneRelief, bumpScale: .063 });
    const neutral = material("#ffffff", { bumpMap: stoneRelief, bumpScale: .048 });
    const tileMaterial = material("#ffffff", { vertexColors: true, roughness: .69, metalness: .08, side: THREE.DoubleSide });
    const eavesMaterial = material("#3b534e", { roughness: .64 });
    const glazedMaterial = material("#829d8b", { roughness: .54, metalness: .13 });
    const silk = material("#e9cb92", { roughness: .9, side: THREE.DoubleSide });
    const lampPaper = material("#ffc476", { emissive: "#e37b30", emissiveIntensity: .48 });
    const bambooMaterial = material("#ffffff", { roughness: .75 });
    const foliageMaterial = material("#ffffff", { roughness: .88, side: THREE.DoubleSide });
    const cliffMaterial = material("#ffffff", { vertexColors: true, flatShading: true });
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const poleGeo = new THREE.CylinderGeometry(.85, 1, 1, 8);
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const lampGeo = new THREE.SphereGeometry(1, 10, 7);
    const scratch = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const long = new THREE.Vector3();

    function addMesh(group, geometry, surface, x = 0, y = 0, z = 0, shadow = true) {
      const mesh = new THREE.Mesh(geometry, surface);
      mesh.position.set(x, y, -z);
      mesh.castShadow = shadow;
      mesh.receiveShadow = shadow;
      group.add(mesh);
      return mesh;
    }

    function geo(positions, colors, indices, uvs) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      if (colors) g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      if (uvs) g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      if (indices) g.setIndex(indices);
      g.computeVertexNormals();
      return g;
    }

    function buildInstances(group, geometry, surface, records, casts = true) {
      if (!records.length) return;
      const set = new THREE.InstancedMesh(geometry, surface, records.length);
      set.castShadow = casts;
      set.receiveShadow = true;
      records.forEach((record, i) => {
        scratch.position.set(...record.at);
        scratch.scale.set(...record.size);
        if (record.quaternion) scratch.quaternion.copy(record.quaternion);
        else scratch.rotation.set(...(record.turn || [0, 0, 0]));
        scratch.updateMatrix();
        set.setMatrixAt(i, scratch.matrix);
        if (record.tint) set.setColorAt(i, color(record.tint));
      });
      set.instanceMatrix.needsUpdate = true;
      group.add(set);
      return set;
    }

    const block = (at, size, tint, turn) => ({ at, size, tint, turn });

    function pole(a, b, radius, tint) {
      long.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const length = long.length();
      return { at: a.map((value, i) => (value + b[i]) * .5), size: [radius, length, radius], tint,
        quaternion: new THREE.Quaternion().setFromUnitVectors(up, long.divideScalar(length)) };
    }

    function valleyGround() {
      const points = [];
      const shades = [];
      const indices = [];
      const colors = [color("#486b45"), color("#93ad65"), color("#657a5d"), color("#c6b48b"), color("#536852")];
      const xSteps = 120;
      const zSteps = 190;
      for (let j = 0; j <= zSteps; j += 1) {
        const z = mix(-58, 426, j / zSteps);
        for (let i = 0; i <= xSteps; i += 1) {
          const x = mix(-147, 172, i / xSteps);
          const y = valleyHeight(x, z);
          points.push(x, y, -z);
          const tone = .48 + .25 * Math.sin(.17 * x - .15 * z) + .23 * Math.cos(.049 * z + .34 * x);
          const close = 1 - smooth(1.6, 4.6, Math.abs(x - trailCenter(z)));
          const wet = 1 - smooth(-.9, .24, y);
          const shade = colors[0].clone().lerp(colors[1], tone).lerp(colors[2], wet * .65)
            .lerp(colors[3], close * .84).lerp(colors[4], wet * (1 - close) * .18);
          shades.push(shade.r, shade.g, shade.b);
          if (i && j) {
            const p = j * (xSteps + 1) + i;
            const a = p - xSteps - 2;
            indices.push(a, a + 1, p - 1, a + 1, p, p - 1);
          }
        }
      }
      addMesh(root, geo(points, shades, indices), material("#ffffff", { vertexColors: true }));
    }

    function broadGround() {
      const bounds = motion.BOUNDS;
      const land = material("#728d62");
      const left = bounds.minX - 6000;
      const right = bounds.maxX + 6000;
      const south = bounds.minZ - 6000;
      const north = bounds.maxZ + 6000;
      const sheets = [[left, right, south, north, -1.96], [left, -146, south, north, -.09],
        [171, right, south, north, -.09], [-146, 171, south, -57, -.09], [-146, 171, 425, north, -.09]];
      for (const [a, b, c, d, y] of sheets) {
        const ground = addMesh(root, new THREE.PlaneGeometry(b - a, d - c), land, (a + b) * .5, y, (c + d) * .5, false);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
      }
    }

    const waterUniforms = { riverTime: { value: 0 } };
    function river() {
      const positions = [];
      const uvs = [];
      const indices = [];
      const length = 162;
      const columns = 6;
      for (let j = 0; j <= length; j += 1) {
        const z = mix(-55, 415, j / length);
        for (let i = 0; i <= columns; i += 1) {
          const f = i / columns;
          positions.push(riverCenter(z) + (f * 2 - 1) * (riverWidth(z) + .2), -.36, -z);
          uvs.push(f, (z + 55) / 36);
          if (i && j) {
            const p = j * (columns + 1) + i;
            indices.push(p - columns - 2, p - columns - 1, p - 1, p - columns - 1, p, p - 1);
          }
        }
      }
      const water = new THREE.ShaderMaterial({
        uniforms: waterUniforms, side: THREE.DoubleSide,
        vertexShader: `
          uniform float riverTime;
          varying vec3 world;
          varying vec2 waterUv;
          varying float waterDepth;
          void main() {
            waterUv = uv;
            vec3 p = position;
            p.y += .019 * sin(p.x * 1.81 + p.z * 1.14 - riverTime * 2.1) + .012 * cos(p.z * 3.4 + riverTime);
            world = (modelMatrix * vec4(p, 1.)).xyz;
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            waterDepth = -mv.z;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform float riverTime;
          varying vec3 world;
          varying vec2 waterUv;
          varying float waterDepth;
          void main() {
            float a = world.x * 1.88 + world.z * 1.2 - riverTime * 2.2;
            float b = world.x * 2.12 - world.z * 3.5 + riverTime * 1.35;
            float c = world.x * .53 + world.z * .49 + riverTime * .62;
            vec3 n = normalize(vec3(.13*cos(a)-.113*sin(b),1.,.12*cos(b)+.105*sin(c)));
            vec3 toEye = normalize(cameraPosition - world);
            float fresnel = pow(1.-clamp(abs(dot(toEye,n)),0.,1.),3.6);
            float reflection = pow(max(0.,dot(reflect(-normalize(vec3(.41,.63,-.37)),n),toEye)),42.);
            float edge = 1. - smoothstep(.7,.98,abs(waterUv.x*2.-1.));
            vec3 blue = mix(vec3(.12,.49,.42),vec3(.018,.255,.29),edge);
            blue = mix(blue,vec3(.39,.74,.77),fresnel*.67);
            float glint = max(0.,sin(a*.83+sin(b*.44))*cos(c*1.6));
            float line = smoothstep(.88,.999,glint)*(.035+.055*fresnel);
            float foam = (1.-edge)*smoothstep(.72,1.,sin(b*.57+sin(c))*sin(a*.4));
            blue += vec3(.58,.77,.7)*(line+foam*.14) + vec3(.7,.68,.45)*reflection*.45;
            blue = mix(blue,vec3(.62,.81,.85),1.-exp(-waterDepth*.0012));
            gl_FragColor = vec4(blue,1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      addMesh(root, geo(positions, null, indices, uvs), water, 0, 0, 0, false);
    }

    function flagstoneGeometry() {
      const outline = [[-.5, -.14], [-.36, -.48], [.22, -.49], [.47, -.31], [.50, .24],
        [.26, .49], [-.31, .45], [-.46, .28]];
      const rings = [[-.55, .90], [.07, 1], [.46, .85]];
      const positions = [];
      const indices = [];
      const uv = [];
      const count = outline.length;
      rings.forEach(([y, radius], ring) => {
        outline.forEach(([x, z], i) => {
          positions.push(x * radius, y + Math.sin(i * 2.3) * .12, z * radius);
          uv.push(x + .5, z + .5);
          if (!ring) return;
          const lower = (ring - 1) * count + i;
          const next = (ring - 1) * count + (i + 1) % count;
          indices.push(lower, lower + count, next, next, lower + count, next + count);
        });
      });
      const last = count * (rings.length - 1);
      positions.push(.08, .55, -.07);
      uv.push(.58, .43);
      for (let i = 0; i < count; i += 1) indices.push(last + count, last + (i + 1) % count, last + i);
      return geo(positions, null, indices, uv);
    }

    function stonePathAndBanks() {
      const random = randomFrom(8351);
      const pavers = [];
      const bank = [];
      const stones = ["#a6a58b", "#b6b39a", "#c2bca2", "#8d927e", "#9aa28f", "#b0b59b"];
      for (let z = -29; z < 225; z += 1.36) {
        const center = trailCenter(z);
        for (let lane = -1; lane <= 1; lane += 1) {
          if (random() < .07) continue;
          const x = center + lane * 1.06 + (random() - .5) * .17;
          pavers.push(block([x, -.022 + random() * .027, -(z + random() * .11)],
            [.86 + random() * .19, .065 + random() * .05, .97 + random() * .26],
            stones[Math.floor(random() * stones.length)], [(random() - .5) * .035, (random() - .5) * .33 + (lane === 0 ? 0 : Math.PI), 0]));
        }
      }
      for (let z = -27; z < 182; z += 1.32) {
        for (const side of [-1, 1]) {
          if (random() < .15) continue;
          const x = riverCenter(z) + side * (riverWidth(z) - .18 + (random() - .46) * 1.7);
          const span = .36 + random() * 1.22;
          bank.push(block([x, Math.max(-.33, valleyHeight(x, z)) + span * .18, -(z + random() * .68)],
            [span, span * (.41 + random() * .31), span * (.58 + random() * .43)],
            stones[Math.floor(random() * stones.length)], [random() * .28, random() * TAU, random() * .22]));
        }
      }
      buildInstances(root, flagstoneGeometry(), neutral, pavers);
      buildInstances(root, rockGeo, neutral, bank);
    }

    function curvedTube(group, points, thickness, surface) {
      const spline = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(spline, Math.max(12, points.length * 2), thickness, 6), surface);
      group.add(tube);
      tube.castShadow = true;
    }

    function drawRoof(group, width, depth, ridge, fall, ornate) {
      const roofColor = [color("#314d4d"), color("#516c65"), color("#758579"), color("#355a5b")];
      const point = (u, t, side, rib = 0) => [u * width * (.76 + t * .24),
        ridge - fall * (1 - Math.pow(1 - t, 1.65)) + Math.pow(t, 3.2) * (.16 + .72 * Math.pow(Math.abs(u), 3.7)) + rib,
        side * t * depth];
      const random = randomFrom(Math.round(width * 1000));
      const lanes = Math.max(35, Math.round(width * 13));
      const rows = 32;
      for (const side of [-1, 1]) {
        const positions = [];
        const shades = [];
        const indices = [];
        for (let j = 0; j <= rows; j += 1) {
          const t = j / rows;
          for (let i = 0; i <= lanes; i += 1) {
            const u = i * 2 / lanes - 1;
            const pleat = Math.cos(i * TAU / 3);
            const overlap = Math.cos(j * TAU / 4);
            positions.push(...point(u, t, side, pleat * .039 + overlap * .014));
            const tint = roofColor[0].clone().lerp(roofColor[1], .22 + .29 * (pleat + 1))
              .lerp(roofColor[3], random() * .28).lerp(roofColor[2], random() * .13 + .035 * overlap);
            shades.push(tint.r, tint.g, tint.b);
            if (i && j) {
              const p = j * (lanes + 1) + i;
              const a = p - lanes - 2;
              if (side < 0) indices.push(a, a + 1, p - 1, a + 1, p, p - 1);
              else indices.push(a, p - 1, a + 1, a + 1, p - 1, p);
            }
          }
        }
        const roof = new THREE.Mesh(geo(positions, shades, indices), tileMaterial);
        roof.receiveShadow = roof.castShadow = true;
        group.add(roof);
        const eave = Array.from({ length: 15 }, (_, i) => point(i / 7 - 1, 1, side));
        curvedTube(group, eave, .1, eavesMaterial);
        for (const end of [-1, 1]) {
          const seam = Array.from({ length: 8 }, (_, j) => point(end, j / 7, side, .045));
          curvedTube(group, seam, .075, glazedMaterial);
        }
      }
      const spine = Array.from({ length: 13 }, (_, i) => {
        const t = i / 6 - 1;
        return [t * width * .79, ridge + .14 + Math.pow(Math.abs(t), 6) * .53, 0];
      });
      curvedTube(group, spine, .118, glazedMaterial);
      if (ornate) {
        for (const end of [-1, 1]) {
          curvedTube(group, [[end * width * .68, ridge + .2, 0], [end * width * .76, ridge + .27, 0],
            [end * width * .81, ridge + .6, 0], [end * width * .795, ridge + .81, 0]], .083, eavesMaterial);
        }
      }
    }

    function inscription(group, text, x, y, z, width) {
      if (typeof document === "undefined") return;
      const canvas = document.createElement("canvas");
      canvas.width = 384;
      canvas.height = 102;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#324b40";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "#c8a872";
      ctx.lineWidth = 4;
      ctx.strokeRect(7, 7, 370, 88);
      ctx.font = "600 57px 'Microsoft YaHei', 'SimSun', serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ead0a0";
      ctx.fillText(text, 192, 53, 349);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 102 / 384),
        new THREE.MeshStandardMaterial({ map: texture, roughness: .87 }));
      sign.position.set(x, y, z);
      group.add(sign);
    }

    function teahouse() {
      const house = new THREE.Group();
      house.name = "問津茶寮";
      house.position.set(TEA_X, 0, -TEA_Z);
      root.add(house);
      const rockBlocks = [];
      const structural = [];
      const joinery = [];
      const slats = [];
      const textiles = [];
      const lanterns = [];
      const warm = ["#ffffff", "#ad8965", "#edc28a", "#c59a6b"];
      const stones = ["#81907d", "#a5a891", "#8a997e", "#a4ae9a", "#c3c3a8"];
      const random = randomFrom(5513);
      for (let row = 0; row < 4; row += 1) {
        const y = (row - 1) * .46;
        for (let i = -6; i <= 6; i += 1) {
          for (const side of [-1, 1]) {
            const x = i * 1.07 + (row % 2) * .26;
            rockBlocks.push(block([x, y + random() * .045, side * 3.85], [1.17, .56, .86],
              stones[Math.floor(random() * stones.length)], [(random() - .5) * .12, (random() - .5) * .21, 0]));
          }
        }
        for (let i = -3; i <= 3; i += 1) {
          for (const side of [-1, 1]) rockBlocks.push(block([side * 6.49, y, i * 1.06], [.89, .57, 1.19], stones[(row + i + 5) % 5], [0, random() * .18, random() * .14]));
        }
      }
      rockBlocks.push(block([0, .98, 0], [14, .33, 8.6], "#b9b6a0"));
      for (let i = 0; i < 6; i += 1) {
        const top = .26 + .18 * i;
        rockBlocks.push(block([3.2, (top - .15) * .5, 6.05 - i * .37], [2.42, top + .15, .54], stones[(i + 2) % 5]));
      }
      for (let i = -10; i <= 10; i += 1) {
        structural.push(block([i * .63, 1.195, .015], [.615, .16, 8.34], warm[(i + 12) % 4]));
      }
      for (const x of [-5.62, -2.8, 0, 2.8, 5.62]) {
        for (const z of [-2.94, 2.94]) {
          structural.push(block([x, 2.78, z], [.28, 3.05, .28], "#c99c66"));
          joinery.push(block([x, 4.17, z], [.73, .22, .66], "#d0a879"));
          joinery.push(block([x, 4.34, z], [1.07, .22, .82], "#b18b5e"));
          rockBlocks.push(block([x, 1.32, z], [.61, .23, .58], "#a6a58e"));
        }
      }
      for (const z of [-2.96, 2.96]) {
        joinery.push(block([0, 4.41, z], [13, .35, .32], "#e0ad71"));
        for (const y of [2.02, 2.15, 3.86]) joinery.push(block([0, y, z < 0 ? -3.67 : 3.7], [12.7, .14, .18], "#c69a67"));
      }
      for (const x of [-5.64, -2.8, 0, 2.8, 5.64]) {
        joinery.push(block([x, 4.35, 0], [.25, .28, 6.83], "#cda66f"));
        for (const z of [-1.41, 1.41]) {
          joinery.push(block([x, 4.88, z], [.19, .21, 3.9], "#c39a73", [z < 0 ? -.34 : .34, 0, 0]));
        }
      }
      for (let i = -18; i <= 18; i += 1) {
        const x = i * .348;
        if (x < 2 || x > 4.4) slats.push(block([x, 1.75, 3.71], [.071, .65, .12], "#c29567"));
        if (i % 2) slats.push(block([x, 2.91, -2.91], [.105, 2.7, .11], "#b99366"));
        if (i % 3 !== 0) slats.push(block([x, 3.77, 2.97], [.084, .28, .102], "#d9b376"));
      }
      for (const side of [-1, 1]) {
        for (let i = -7; i <= 7; i += 1) {
          slats.push(block([side * 6.27, 1.79, i * .48], [.105, .75, .1], "#b48c61"));
        }
        joinery.push(block([side * 6.27, 2.045, 0], [.15, .15, 7.55], "#c59e6b"));
      }
      for (const x of [-4.2, -.9, 3.4]) {
        structural.push(block([x, 2.01, .46], [1.44, .12, .75], "#c69b63"));
        for (const i of [-1, 1]) for (const j of [-1, 1]) structural.push(block([x + i * .54, 1.65, .46 + j * .25], [.11, .65, .12], "#ad8860"));
        joinery.push(block([x, 1.63, 1.59], [1.33, .09, .38], "#b38e65"));
        rockBlocks.push(block([x - .11, 2.12, .44], [.34, .15, .22], "#a8bd8f", [0, .61, 0]));
      }
      for (const x of [-5.77, -2.78, 2.79, 5.72]) {
        const outer = Math.abs(x) > 4;
        const y = outer ? 3.51 : 3.7;
        lanterns.push(block([x, y, 3.53], [.215, .31, .215], outer ? "#ffd390" : "#ffe2a3"));
        joinery.push(block([x, y + .29, 3.53], [.26, .064, .24], "#bc7d47"));
        joinery.push(block([x, y - .29, 3.53], [.23, .069, .22], "#a67549"));
        joinery.push(block([x, y + .45, 3.53], [.027, .28, .028], "#9b623b"));
        textiles.push(block([x, y - .365, 3.53], [.061, .17, .035], "#dda366"));
      }
      for (const x of [-3.72, -3.44, 3.5, 3.77]) {
        textiles.push(block([x, 3.59, 3.06], [.24, .79, .033], x < 0 ? "#f1ddaa" : "#dab375", [0, .02, x / 40]));
      }
      for (let x = -6.58; x <= 6.59; x += .43) {
        joinery.push(block([x, 4.23, 3.88], [.125, .12, .73], "#e4b77d", [-.12, 0, 0]));
      }
      buildInstances(house, boxGeo, neutral, rockBlocks);
      buildInstances(house, boxGeo, timber, structural);
      buildInstances(house, boxGeo, darkTimber, joinery);
      buildInstances(house, boxGeo, timber, slats, false);
      buildInstances(house, boxGeo, silk, textiles);
      buildInstances(house, lampGeo, lampPaper, lanterns, false);
      drawRoof(house, 7.17, 4.44, 6.09, 1.98, true);
      inscription(house, "問津茶寮", 0, 4.28, 4, 2.16);
    }

    function leafGeometry() {
      return geo([0, 0, 0, -.15, .51, .01, 0, .63, .078, .12, .53, .01, .018, 1, -.034],
        null, [0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]);
    }

    function bambooAndReeds() {
      const stems = [];
      const nodes = [];
      const leaves = [];
      const grass = [];
      const undergrowthStones = [];
      const random = randomFrom(90177);
      const stalk = ["#6e8540", "#84994a", "#a5ac63", "#536f36", "#647b3c"];
      const leaf = ["#5d853d", "#75934f", "#9aac53", "#4a7736", "#425d34", "#a9b966"];
      const groves = [[-5, 5, 13, 10], [-8.3, 13, 11, 9], [-4.7, 20, 7, 7], [-9.3, 26, 11, 11],
        [18.8, 32, 12, 10], [32, 73, 16, 12], [39, 78, 16, 11], [-26, 53, 16, 9], [-31, 95, 15, 12]];
      for (const [worldX, worldZ, count, tallest] of groves) {
        for (let i = 0; i < count; i += 1) {
          const x = worldX + (random() - .5) * 5.9;
          const z = worldZ + (random() - .5) * 5.9;
          const y = Math.max(-.21, valleyHeight(x, z));
          const h = (.46 + random() * .54) * tallest;
          const sway = (random() - .44) * 2.6;
          const curl = (random() - .54) * 2.4;
          const thickness = .038 + random() * .063;
          const tint = stalk[Math.floor(random() * stalk.length)];
          const points = Array.from({ length: 8 }, (_, n) => {
            const t = n / 7;
            return [x + sway * t * t, y + h * t, -z + curl * t * t];
          });
          for (let j = 1; j < points.length; j += 1) {
            const p = points[j];
            stems.push(pole(points[j - 1], p, thickness * (1 - .55 * j / points.length), tint));
            nodes.push(block(p, [thickness * 1.06, .033, thickness * 1.06], "#b4b471"));
            if (j < 3) continue;
            for (let k = 0; k < 4; k += 1) {
              const angle = random() * TAU;
              const length = .48 + random() * 1.15;
              const tip = [p[0] + Math.cos(angle) * length, p[1] + .22 + random() * .45,
                p[2] + Math.sin(angle) * length];
              stems.push(pole(p, tip, thickness * .22, tint));
              for (let l = 0; l < 7; l += 1) {
                const f = .19 + random() * .94;
                const at = p.map((value, index) => mix(value, tip[index], f));
                const size = .28 + random() * .51;
                leaves.push(block(at, [size * (.72 + random() * .35), size, size], leaf[Math.floor(random() * leaf.length)],
                  [1.1 + random() * .9, -angle + (random() - .5) * 1.8, (random() - .5) * .82]));
              }
            }
          }
        }
      }
      for (let z = -15; z < 167; z += .82) {
        for (const side of [-1, 1]) for (let i = 0; i < 4; i += 1) {
          const x = riverCenter(z) + side * (riverWidth(z) + .26 + random() * 2.15);
          const y = valleyHeight(x, z);
          if (y < -.31) continue;
          for (let j = 0; j < 3; j += 1) {
            const size = .17 + random() * .43;
            grass.push(block([x + random() * .17, y, -z + random() * .86], [size * .42, size, 1],
              leaf[Math.floor(random() * leaf.length)], [(random() - .5) * .85, random() * TAU, (random() - .5) * .94]));
          }
        }
      }
      const understory = ["#859451", "#9dac60", "#b4b371", "#5e7950", "#697f46", "#516746"];
      const darkStone = ["#71856d", "#8b9380", "#92968a", "#aaa891", "#969d81"];
      for (let i = 0; i < 195; i += 1) {
        const z = -7 + random() * 45;
        const x = trailCenter(z) - 2.12 - Math.pow(random(), .83) * 10.2;
        const y = valleyHeight(x, z);
        if (i % 4 === 0) {
          const scale = .15 + Math.pow(random(), 1.5) * .7;
          const stoneX = Math.min(x, trailCenter(z) - 2.95);
          undergrowthStones.push(block([stoneX, valleyHeight(stoneX, z) + scale * .18, -z], [scale * 1.26, scale * .54, scale * (.77 + random() * .72)],
            darkStone[Math.floor(random() * darkStone.length)], [(random() - .5) * .38, random() * TAU, (random() - .5) * .22]));
        }
        const blades = 4 + Math.floor(random() * 5);
        const lush = .7 + random() * .65;
        const cardinal = random() * TAU;
        for (let j = 0; j < blades; j += 1) {
          const yaw = cardinal + j * TAU / blades;
          const size = (.10 + Math.pow(random(), 1.25) * .54) * lush;
          grass.push(block([x + (random() - .5) * .29, y + .019, -z + (random() - .5) * .31],
            [size * (.33 + random() * .27), size, size * .66], understory[Math.floor(random() * understory.length)],
            [.15 + random() * .67, yaw, (random() - .5) * 1.25]));
        }
      }
      buildInstances(root, poleGeo, bambooMaterial, stems);
      buildInstances(root, poleGeo, bambooMaterial, nodes, false);
      const geometry = leafGeometry();
      buildInstances(root, geometry, foliageMaterial, leaves, false);
      buildInstances(root, geometry, foliageMaterial, grass, false);
      buildInstances(root, rockGeo, neutral, undergrowthStones);
    }

    function limestone(seed, coolness) {
      const random = randomFrom(seed);
      const sides = 18;
      const rows = [0, .08, .17, .23, .34, .42, .49, .58, .66, .74, .83, .92, 1];
      const width = [1, .93, .88, .79, .78, .67, .65, .61, .52, .50, .39, .28, .13];
      const ridges = Array.from({ length: sides }, () => .74 + random() * .48);
      const crestShift = (random() - .5) * .67;
      const cliffBase = color("#536b5e").lerp(color("#6e9caf"), coolness);
      const cliffSun = color("#a1ad96").lerp(color("#add0dc"), coolness);
      const foliage = color("#3d633b").lerp(color("#6c9691"), coolness);
      const points = [];
      const shades = [];
      const indices = [];
      rows.forEach((y, j) => {
        for (let i = 0; i < sides; i += 1) {
          const angle = i / sides * TAU;
          const ledge = .94 + .13 * Math.cos(angle * 2 + j * .83);
          const r = width[j] * ridges[i] * ledge * (.87 + random() * .24);
          const x = Math.cos(angle) * r + crestShift * y;
          const z = Math.sin(angle) * r + Math.sin(y * 5) * .12;
          points.push(x, y + (random() - .5) * .046, z);
          const lit = clamp(.45 + .28 * Math.sin(angle + .58) + .11 * random(), 0, 1);
          const tint = cliffBase.clone().lerp(cliffSun, lit);
          const onShelf = .17 + .60 * smooth(-.35, .73, Math.sin(angle * 2.2 + j * 1.82) + .31 * Math.cos(angle * 6 - j));
          tint.lerp(foliage, onShelf * (j > 9 ? .54 : 1) * (1 - coolness * .67));
          shades.push(tint.r, tint.g, tint.b);
          if (j) {
            const here = j * sides + i;
            const next = j * sides + (i + 1) % sides;
            indices.push(here - sides, here, next - sides, next - sides, here, next);
          }
        }
      });
      const center = points.length / 3;
      points.push(crestShift * .88, 1.045, -.08);
      shades.push(cliffSun.r, cliffSun.g, cliffSun.b);
      for (let i = 0; i < sides; i += 1) indices.push(center - sides + i, center, center - sides + (i + 1) % sides);
      return geo(points, shades, indices);
    }

    function ridgePavilion(summit, angle, scale) {
      const lodge = new THREE.Group();
      lodge.name = "峰顶山阁";
      lodge.position.copy(summit);
      lodge.rotation.y = angle;
      lodge.scale.setScalar(scale);
      root.add(lodge);
      const posts = [];
      const fittings = [block([0, .48, 0], [4.6, .19, 2.74], "#b09472")];
      addMesh(lodge, boxGeo, stone, 0, -.24, 0, false).scale.set(4.7, 1.22, 2.78);
      for (const x of [-1.86, 0, 1.86]) {
        for (const z of [-1.03, 1.03]) posts.push(block([x, 1.35, z], [.14, 1.85, .14], "#b58250"));
      }
      for (const z of [-1.06, 1.06]) fittings.push(block([0, 2.30, z], [4.27, .24, .17], "#b0956b"));
      buildInstances(lodge, boxGeo, timber, posts, false);
      buildInstances(lodge, boxGeo, darkTimber, fittings, false);
      drawRoof(lodge, 2.65, 1.68, 3.12, .73, false);
    }

    function cliffs() {
      const cliffs = [
        [-31, 150, 16, 25, 19, .10], [-53, 178, 24, 35, 24, .13], [-81, 202, 28, 28, 25, .18],
        [8.5, 156, 20, 34.5, 26, .12], [25, 172, 17, 25, 17, .14], [46, 154, 24, 21, 21, .12],
        [72, 193, 32, 40, 28, .19], [102, 221, 28, 38, 23, .29], [-114, 236, 35, 43, 28, .26],
        [-145, 279, 28, 53, 24, .36], [-87, 299, 33, 62, 32, .35], [-38, 317, 34, 70, 26, .38],
        [22, 341, 30, 61, 32, .40], [67, 346, 25, 73, 28, .42], [117, 363, 46, 64, 38, .45],
        [-211, 491, 50, 94, 45, .50], [-144, 502, 45, 110, 31, .57], [-79, 537, 42, 112, 37, .60],
        [-20, 605, 52, 118, 44, .64], [39, 577, 34, 129, 48, .61], [87, 655, 60, 164, 47, .66],
        [176, 575, 65, 114, 49, .69], [244, 645, 48, 140, 49, .74], [-269, 701, 70, 151, 60, .77],
        [-198, 827, 61, 175, 71, .84], [-102, 887, 63, 209, 62, .83], [48, 981, 82, 230, 82, .87],
        [187, 923, 89, 191, 58, .88], [309, 1018, 75, 202, 91, .88], [-361, 948, 93, 189, 79, .86],
      ];
      const trees = [];
      const trunks = [];
      const forest = ["#2d4d37", "#405b3a", "#567143", "#71834d", "#496748", "#627d54"];
      cliffs.forEach(([x, z, width, height, depth, tone], index) => {
        const geometry = limestone(120 + index * 97, tone);
        const mesh = addMesh(root, geometry, cliffMaterial, x, -.82, z, index < 9);
        mesh.scale.set(width, height, depth);
        mesh.rotation.y = index * 1.83;
        if (index > 19) return;
        mesh.updateMatrix();
        const surface = geometry.getAttribute("position");
        if (index === 6 || index === 12) {
          const summit = new THREE.Vector3().fromBufferAttribute(surface, surface.count - 1).applyMatrix4(mesh.matrix);
          ridgePavilion(summit, index === 6 ? -.28 : .31, index === 6 ? 1 : 1.25);
        }
        const random = randomFrom(2398 + index * 1371);
        const p = new THREE.Vector3();
        for (const ledge of [1, 3, 6, 8]) {
          if (index > 12 && ledge === 1) continue;
          for (let side = 0; side < 18; side += 1) {
            if (random() > (ledge === 6 ? .52 : .37)) continue;
            p.fromBufferAttribute(surface, ledge * 18 + side).applyMatrix4(mesh.matrix);
            if (p.z + z < -depth * .25) continue;
            const size = (.53 + random() * .97) * (index > 9 ? 1.46 : 1);
            trunks.push(pole([p.x, p.y - .37, p.z], [p.x + .16, p.y + size, p.z + .13], Math.max(.045, size * .067), "#57614a"));
            for (let lobe = 0; lobe < 3; lobe += 1) {
              const leaf = forest[Math.floor(random() * forest.length)];
              const radius = size * (.64 + random() * .57);
              trees.push(block([p.x + (random() - .5) * size, p.y + size * (.6 + lobe * .21), p.z + (random() - .3) * size],
                [radius * 1.12, radius * .54, radius * .93], leaf, [0, random() * TAU, -.09 + random() * .18]));
            }
          }
        }
      });
      buildInstances(root, poleGeo, bambooMaterial, trunks, false);
      buildInstances(root, new THREE.IcosahedronGeometry(1, 1), foliageMaterial, trees, false);
    }

    function riceTerraces() {
      const lighter = color("#9eb55e");
      const darker = color("#78944e");
      const clay = color("#a59967");
      const ochre = color("#8b885a");
      const positions = [];
      const shades = [];
      const random = randomFrom(77193);
      function face(a, b, c, d, light) {
        for (const point of [a, b, c, a, c, d]) {
          positions.push(...point);
          shades.push(light.r, light.g, light.b);
        }
      }
      for (const [x, z, breadth, steps] of TERRACES) {
        for (let step = 0; step < steps; step += 1) {
          const y = .43 + step * .85;
          const start = z + step * 4.12;
          const mid = x + step * 1.3;
          const radius = breadth * (1 - .024 * step);
          const sample = (f, offset, y) => [mid + radius * f,
            y, -(terraceContour(start, f, step) + offset)];
          for (let col = 0; col < 24; col += 1) {
            const a = col / 12 - 1;
            const b = (col + 1) / 12 - 1;
            const shade = darker.clone().lerp(lighter, random());
            const earth = ochre.clone().lerp(clay, random());
            face(sample(a, 0, y), sample(b, 0, y), sample(b, 4.25, y), sample(a, 4.25, y), shade);
            face(sample(a, 0, y - .88), sample(b, 0, y - .88), sample(b, 0, y), sample(a, 0, y), earth);
            face(sample(a, .14, y + .034), sample(b, .14, y + .037), sample(b, .5, y + .037), sample(a, .5, y + .034), lighter);
            const rice = shade.clone().lerp(lighter, .63);
            for (let row = 0; row < 2; row += 1) {
              const offset = 1.45 + row * 1.31;
              face(sample(a, offset, y + .013), sample(b, offset, y + .013), sample(b, offset + .16, y + .024),
                sample(a, offset + .16, y + .024), rice);
            }
          }
        }
      }
      addMesh(root, geo(positions, shades), material("#ffffff", { vertexColors: true, side: THREE.DoubleSide }), 0, 0, 0, false);
    }

    const cascadeUniforms = { flowTime: { value: 0 } };
    function waterfalls() {
      const stream = new THREE.ShaderMaterial({
        uniforms: cascadeUniforms, transparent: true, side: THREE.DoubleSide, depthWrite: false,
        vertexShader: `
          varying vec2 curtain;
          void main() { curtain = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
        fragmentShader: `
          uniform float flowTime;
          varying vec2 curtain;
          void main() {
            float moving = curtain.y * 91. + flowTime * 13.;
            float fibers = sin(curtain.x*91. + sin(moving*.17)*.76) * .36 + .5;
            float bubbles = pow(max(0.,cos(moving + cos(curtain.x*67.))),9.);
            float edge = smoothstep(0.,.15,curtain.x) * (1.-smoothstep(.85,1.,curtain.x));
            float pool = 1.-smoothstep(.01,.12,curtain.y);
            vec3 shade = mix(vec3(.23,.53,.57),vec3(.86,.98,.91),clamp(.2 + fibers*.57 + bubbles*.32 + pool*.2,0.,1.));
            gl_FragColor = vec4(shade,edge*(.68+fibers*.24));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      const drops = [[2.7, 141.6, 29.1, 2.4, 5.2], [5.4, 143.2, 26.1, 1.26, 6.1], [-47, 176.8, 27.4, 1.48, 5.9]];
      for (const [x, z, height, width, run] of drops) {
        const points = [];
        const uvs = [];
        const indices = [];
        for (let row = 0; row <= 16; row += 1) {
          const t = row / 16;
          for (let col = 0; col <= 4; col += 1) {
            const f = col / 4;
            const plume = width * (1 + t * t * .43);
            points.push(x + (f - .5) * plume - t * t * 1.2, height * (1 - t) - .36, -z + t * t * run + Math.sin(f * TAU) * .26);
            uvs.push(f, 1 - t);
            if (row && col) {
              const p = row * 5 + col;
              indices.push(p - 6, p - 5, p - 1, p - 5, p, p - 1);
            }
          }
        }
        addMesh(root, geo(points, null, indices, uvs), stream, 0, 0, 0, false).renderOrder = 3;
      }
    }

    function mistTexture() {
      const size = 80;
      const rgba = new Uint8Array(size * size * 4);
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const u = (x + .5) * 2 / size - 1;
          const v = (y + .5) * 2 / size - 1;
          const body = Math.max(0, 1 - (u * u + v * v));
          const ripple = .73 + .25 * Math.sin(u * 7 + v * 9) + .08 * Math.sin(u * 21 - v * 25);
          const p = (x + y * size) * 4;
          rgba[p] = rgba[p + 1] = rgba[p + 2] = 255;
          rgba[p + 3] = Math.round(Math.pow(body, 2.6) * ripple * 145);
        }
      }
      const map = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
      map.magFilter = THREE.LinearFilter;
      map.minFilter = THREE.LinearFilter;
      map.needsUpdate = true;
      return map;
    }

    const cloudTexture = mistTexture();
    const driftSprites = [];
    function mistSprite(x, y, z, width, height, opacity, drift = false) {
      const material = new THREE.SpriteMaterial({ map: cloudTexture, color: paleCloud, opacity, depthWrite: false, transparent: true });
      const sprite = new THREE.Sprite(material);
      sprite.position.set(x, y, -z);
      sprite.scale.set(width, height, 1);
      root.add(sprite);
      if (drift) driftSprites.push({ sprite, x, y, z, phase: (x + y) * .081 });
      return sprite;
    }

    function valleyMist() {
      const random = randomFrom(3121);
      for (const [z, y, breadth, count] of [[186, 8, 175, 5], [282, 24, 235, 8], [450, 47, 344, 8], [682, 79, 490, 9]]) {
        for (let i = 0; i < count; i += 1) {
          const x = ((i + random() * .75) / count - .5) * breadth;
          mistSprite(x, y + (random() - .5) * 13, z + random() * 36, 59 + random() * 84,
            12 + random() * 19, .36 + random() * .18, true);
        }
      }
      for (let i = 0; i < 5; i += 1) mistSprite(1.4 + (random() - .5) * 8, .35 + random() * 2.4,
        133 + random() * 5.7, 4 + random() * 8, 1.3 + random() * 2.9, .63, true);
    }

    function rockWall() {
      const random = randomFrom(751329);
      const stones = ["#69786e", "#809287", "#758276", "#97a995", "#69796c", "#7f9075"];
      const shells = [];
      for (const wall of motion.OBSTACLES) {
        const core = addMesh(root, boxGeo, stone, wall.x, wall.height * .5, wall.z);
        core.scale.set(wall.halfX * 2 - .45, wall.height - .65, wall.halfZ * 2 - .62);
        for (let x = -wall.halfX + 2.3; x < wall.halfX - 1; x += 4.15) {
          for (let level = 0; level < 5; level += 1) {
            for (const side of [-1, 1]) {
              const tint = stones[Math.floor(random() * stones.length)];
              shells.push(block([wall.x + x + (random() - .5) * 1.17, wall.height * (.10 + level * .198),
                -wall.z + side * (wall.halfZ - .4 + random() * .12)],
              [2.5 + random() * 1.3, 1.62 + random() * .98, .75 + random() * .88], tint,
              [(random() - .5) * .3, random() * TAU, (random() - .5) * .35]));
            }
          }
        }
      }
      buildInstances(root, rockGeo, neutral, shells);
    }

    const portals = [];
    function arrayPad(label) {
      const group = new THREE.Group();
      group.position.set(label.x, .1, -label.z);
      group.name = label.name;
      root.add(group);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(4.08, 4.32, .28, 24), stone);
      pad.position.y = -.03;
      pad.receiveShadow = true;
      group.add(pad);
      const trim = new THREE.MeshBasicMaterial({ color: "#649d88" });
      const glow = new THREE.MeshBasicMaterial({ color: "#b6f5ce", transparent: true, opacity: .73, depthWrite: false });
      for (const radius of [1.45, 2.76, 3.79]) {
        const trace = new THREE.Mesh(new THREE.RingGeometry(radius - .045, radius, 48), glow);
        trace.rotation.x = -Math.PI / 2;
        trace.position.y = .14;
        group.add(trace);
      }
      const rim = [];
      const marks = [];
      for (let i = 0; i < 12; i += 1) {
        const angle = i / 12 * TAU;
        rim.push(block([Math.cos(angle) * 4.4, .23, Math.sin(angle) * 4.4], [.31, .79, .41],
          i % 2 ? "#a1ad8d" : "#829f83", [0, -angle, 0]));
        marks.push(block([Math.cos(angle) * 3.23, .143, Math.sin(angle) * 3.23], [.24, .032, .055], "#a4d5af", [0, -angle, 0]));
      }
      buildInstances(group, boxGeo, neutral, rim);
      buildInstances(group, boxGeo, trim, marks, false);
      portals.push({ group, glow });
    }

    function archBridge(label) {
      const bridge = new THREE.Group();
      bridge.position.set(label.x, -.07, -label.z);
      bridge.name = label.name;
      root.add(bridge);
      const stones = [];
      const caps = [];
      for (let i = -8; i <= 8; i += 1) {
        const x = i * 1.19;
        const h = 2.27 - 2.02 * (i / 8) ** 2;
        stones.push(block([x, h - .24, 0], [1.26, .52, 3.17], i % 2 ? "#a2aa95" : "#b3baa4", [0, 0, i / -39]));
        for (const side of [-1, 1]) {
          caps.push(block([x, h + .22, side * 1.64], [1.25, .48, .23], "#a7b198", [0, 0, i / -38]));
          if (i % 3 === 0) caps.push(block([x, h + .55, side * 1.64], [.29, .54, .28], "#bcc0aa"));
        }
      }
      buildInstances(bridge, boxGeo, neutral, stones);
      buildInstances(bridge, boxGeo, neutral, caps);
    }

    function landBeacons() {
      const beacons = [];
      for (const landmark of motion.LANDMARKS) {
        if (landmark.kind === "portal") { arrayPad(landmark); continue; }
        if (landmark.kind === "bridge") { archBridge(landmark); continue; }
        if (!["tower", "gate", "peak", "gully"].includes(landmark.kind)) continue;
        const group = new THREE.Group();
        group.name = landmark.name;
        group.position.set(landmark.x, 0, -landmark.z);
        root.add(group);
        beacons.push(group);
        if (landmark.kind === "peak" || landmark.kind === "gully") {
          const stele = addMesh(group, rockGeo, stone);
          const tall = landmark.kind === "peak" ? 5.7 : 2.3;
          stele.scale.set(1.23, tall, .65);
          stele.position.y = tall * .78;
          inscription(group, landmark.name, 0, tall * 1.02, .72, 1.53);
          continue;
        }
        const tall = landmark.kind === "tower";
        const size = Math.hypot(landmark.x, landmark.z) > 5000 ? 1.4 : 1;
        group.scale.setScalar(size);
        const foot = addMesh(group, boxGeo, stone);
        foot.scale.set(6.8, .56, 4.75);
        foot.position.y = .26;
        const poles = [];
        for (const x of [-2.49, 2.49]) for (const z of [-1.58, 1.58]) {
          poles.push(block([x, 2.01, z], [.31, 3.12, .31], "#b39163"));
          if (tall) poles.push(block([x * .69, 4.4, z * .69], [.24, 2.6, .24], "#bb9865"));
        }
        poles.push(block([0, 3.42, 0], [5.8, .3, 4.2], "#b39068"));
        buildInstances(group, boxGeo, timber, poles);
        drawRoof(group, 3.78, 2.28, 4.77, 1.41, false);
        if (tall) drawRoof(group, 2.63, 1.83, 7.13, 1.38, false);
        inscription(group, landmark.name, 0, 3.39, 2.15, 1.58);
      }
      return beacons;
    }

    function farValley() {
      const plots = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 9), material("#ffffff", { side: THREE.DoubleSide }), 96);
      const spires = new THREE.InstancedMesh(limestone(53127, .36), cliffMaterial, 81);
      plots.count = spires.count = 0;
      plots.receiveShadow = true;
      plots.frustumCulled = spires.frustumCulled = false;
      root.add(plots, spires);
      let column = Infinity;
      let row = Infinity;
      const palette = ["#6a865c", "#91a268", "#778f58", "#758d68", "#8b9d65", "#849573"];
      return (state) => {
        const cx = Math.floor(state.x / 310);
        const cz = Math.floor(state.z / 310);
        if (cx === column && cz === row) return;
        column = cx;
        row = cz;
        let plotCount = 0;
        let spireCount = 0;
        for (let r = row - 4; r <= row + 4; r += 1) {
          for (let c = column - 4; c <= column + 4; c += 1) {
            const random = randomFrom(Math.imul(c, 60193493) ^ Math.imul(r, 14278593) ^ 87123);
            const x = c * 310 + 44 + random() * 223;
            const z = r * 310 + 44 + random() * 223;
            if (Math.abs(x) < 174 && z > -68 && z < 438) continue;
            scratch.position.set(x, -.076, -z);
            scratch.scale.set(26 + random() * 70, 23 + random() * 62, 1);
            scratch.rotation.set(-Math.PI / 2, 0, random() * TAU);
            scratch.updateMatrix();
            plots.setMatrixAt(plotCount, scratch.matrix);
            plots.setColorAt(plotCount++, color(palette[Math.floor(random() * palette.length)]));
            if (random() < .43 && (Math.abs(x) > 365 || z < -110 || z > 1220)) {
              scratch.position.set(x + (random() - .5) * 37, -.8, -z);
              scratch.scale.set(11 + random() * 38, 28 + random() * 88, 10 + random() * 33);
              scratch.rotation.set(0, random() * TAU, 0);
              scratch.updateMatrix();
              spires.setMatrixAt(spireCount++, scratch.matrix);
            }
          }
        }
        plots.count = plotCount;
        spires.count = spireCount;
        plots.instanceMatrix.needsUpdate = spires.instanceMatrix.needsUpdate = true;
        if (plots.instanceColor) plots.instanceColor.needsUpdate = true;
      };
    }

    function highClouds() {
      const mist = [];
      for (let i = 0; i < 62; i += 1) {
        const sprite = mistSprite(0, 0, 0, 100, 19, 0);
        sprite.visible = false;
        mist.push(sprite);
      }
      let key = "";
      let bank = [];
      return (state) => {
        const cell = 625;
        const layer = 465;
        const x = Math.floor(state.x / cell);
        const z = Math.floor(state.z / cell);
        const y = Math.floor(state.y / layer);
        const zone = `${x},${y},${z}`;
        if (zone !== key) {
          key = zone;
          bank = [];
          for (let altitude = -3; altitude <= 3; altitude += 1) {
            const v = y + altitude;
            if (v < 0) continue;
            for (let r = z - 2; r <= z + 2; r += 1) {
              for (let c = x - 2; c <= x + 2; c += 1) {
                const random = randomFrom(Math.imul(c, 4254971) ^ Math.imul(r, 7428311) ^ Math.imul(v, 871327));
                bank.push({ x: c * cell + random() * cell, z: r * cell + random() * cell,
                  y: v * layer + 110 + random() * 207, width: 83 + random() * 176, height: 15 + random() * 35 });
              }
            }
          }
        }
        const presence = smooth(87, 420, state.y);
        let used = 0;
        for (const cloud of bank) {
          if (!presence || used === mist.length) break;
          const range = Math.hypot(state.x - cloud.x, state.y - cloud.y, state.z - cloud.z);
          const opacity = presence * (1 - smooth(765, 1190, range)) * smooth(24, 136, range) * .48;
          if (opacity < .007) continue;
          const sprite = mist[used++];
          sprite.visible = true;
          sprite.position.set(cloud.x, cloud.y, -cloud.z);
          sprite.scale.set(cloud.width, cloud.height, 1);
          sprite.material.opacity = opacity;
        }
        for (; used < mist.length; used += 1) mist[used].visible = false;
      };
    }

    broadGround();
    valleyGround();
    river();
    stonePathAndBanks();
    teahouse();
    bambooAndReeds();
    cliffs();
    riceTerraces();
    waterfalls();
    valleyMist();
    rockWall();
    const beacons = landBeacons();
    const updateFarValley = farValley();
    const updateClouds = highClouds();
    const crossing = motion.LANDMARKS.find((landmark) => landmark.kind === "bridge");
    const arrayCenters = motion.LANDMARKS.filter((landmark) => landmark.kind === "portal");
    let elapsed = 0;

    function heightAt(x, z, includeTea = true) {
      const ground = valleyHeight(x, z);
      let surface = ground;
      if (z >= -55 && z <= 415 && Math.abs(x - riverCenter(z)) < riverWidth(z) + .18) surface = Math.max(surface, -.36);
      if (z >= -29 && z <= 225) {
        const trail = 1 - smooth(1.19, 1.76, Math.abs(x - trailCenter(z)));
        surface = mix(surface, Math.max(surface, .035), trail);
      }
      if (includeTea && Math.abs(x - TEA_X) < 7.2 && Math.abs(z - TEA_Z) < 7) {
        const deck = (1 - smooth(6.21, 6.96, Math.abs(x - TEA_X))) * (1 - smooth(3.62, 4.37, Math.abs(z - TEA_Z)));
        const approach = (1 - smooth(.87, 1.33, Math.abs(x - TEA_X - 3.2))) *
          smooth(TEA_Z - 6.65, TEA_Z - 4.11, z) * (1 - smooth(TEA_Z - 3.8, TEA_Z - 3.05, z));
        surface = mix(surface, 1.275, Math.max(deck, approach));
      }
      for (const [cx, cz, breadth, steps] of TERRACES) {
        if (Math.abs(x - cx) > breadth + steps * 1.3 || z < cz - 1.2 || z > cz + steps * 4.12 + 6) continue;
        for (let step = 0; step < steps; step += 1) {
          const fraction = (x - cx - step * 1.3) / (breadth * (1 - .024 * step));
          if (Math.abs(fraction) > 1.02) continue;
          const distance = z - terraceContour(cz + step * 4.12, fraction, step);
          const tread = smooth(-.4, .42, distance) * (1 - smooth(3.62, 4.46, distance)) *
            (1 - smooth(.96, 1.02, Math.abs(fraction)));
          surface = Math.max(surface, mix(ground, .43 + step * .85, tread));
        }
      }
      if (crossing && Math.abs(x - crossing.x) < 10.34 && Math.abs(z - crossing.z) < 1.92) {
        const ax = Math.abs(x - crossing.x);
        const deck = (1 - smooth(9.1, 10.31, ax)) * (1 - smooth(1.52, 1.92, Math.abs(z - crossing.z)));
        surface = Math.max(surface, mix(surface, 2.22 - 2.02 * (ax / 9.52) ** 2, deck));
      }
      for (const pad of arrayCenters) {
        const blend = 1 - smooth(3.7, 4.33, Math.hypot(x - pad.x, z - pad.z));
        surface = mix(surface, Math.max(surface, .21), blend);
      }
      return surface;
    }

    function update(state, dt) {
      elapsed += clamp(dt, 0, .1);
      waterUniforms.riverTime.value = elapsed;
      cascadeUniforms.flowTime.value = elapsed;
      for (const fog of driftSprites) {
        fog.sprite.position.x = fog.x + Math.sin(elapsed * .12 + fog.phase) * Math.min(5, fog.sprite.scale.x * .08);
        fog.sprite.position.y = fog.y + Math.sin(elapsed * .27 + fog.phase) * Math.min(1.2, fog.sprite.scale.y * .10);
      }
      for (const beacon of beacons) beacon.visible = Math.hypot(beacon.position.x - state.x, beacon.position.z + state.z) < 2700;
      for (const portal of portals) {
        portal.group.visible = Math.hypot(portal.group.position.x - state.x, portal.group.position.z + state.z) < 1950;
        portal.glow.opacity = .68 + .17 * Math.sin(elapsed * 1.3);
      }
      updateFarValley(state);
      updateClouds(state);
    }

    return { root, update, heightAt };
  }

  if (typeof module === "object" && module.exports) module.exports = { create };
  if (globalThis.window) globalThis.window.WuJadeWorld = { create };
})();
