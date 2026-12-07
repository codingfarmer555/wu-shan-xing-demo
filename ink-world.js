(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (number, low, high) => Math.max(low, Math.min(high, number));
  const mix = (a, b, t) => a + (b - a) * t;
  function ease(low, high, at) {
    const t = clamp((at - low) / (high - low), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function seed(value) {
    return () => {
      value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  const PAPER = 0xd2c4a5;
  const STONE = 0xaaa38c;
  const FERN = 0x647652;
  const MOSS = 0x8b956c;
  const JADE = 0x56847a;
  const DARK = 0x303d36;
  const LACQUER = 0x845346;
  const WOOD = 0x705941;
  const BRASS = 0xc6a775;
  const EMBER = 0xe4a767;
  const DETAIL = { x: 725, low: -540, high: 3540 };
  const TEA = { x: 18.4, z: 31.8, floor: 1.30 };

  function riverX(z) {
    return 10.7 + Math.sin(z * .022) * 3.8 + Math.sin(z * .006) * 8 - ease(74, 280, z) * 53 +
      ease(380, 660, z) * 24 + Math.sin(z * .0034) * 22 * ease(370, 800, z);
  }

  function channelWidth(z) {
    return 3.75 + .55 * Math.sin(z * .035) + 1.8 * ease(4, 29, z) - 1.1 * ease(60, 108, z) +
      ease(850, 2400, z) * 4.2;
  }

  function riverFade(z) {
    return ease(DETAIL.low, DETAIL.low + 42, z) * (1 - ease(DETAIL.high - 68, DETAIL.high, z));
  }

  function pathX(z) {
    const near = -.35 + 1.75 * Math.sin(z * .029) + Math.sin(z * .009) * 2;
    return near + ease(48, 195, z) * (-13 + Math.sin(z * .019) * 9) + ease(272, 515, z) * 13;
  }

  function rawHeight(x, z) {
    if (Math.abs(x) >= DETAIL.x || z <= DETAIL.low || z >= DETAIL.high) return 0;
    const fade = riverFade(z) * (1 - ease(DETAIL.x - 80, DETAIL.x, Math.abs(x)));
    const bank = Math.abs(x - riverX(z)) - channelWidth(z);
    const channel = -0.64 * (1 - ease(-.15, 1.1, bank));
    const groundTone = Math.sin(z * .052 + x * .123) * .14 + Math.sin(z * .016 - x * .038) * .23;
    const pathFlat = 1 - ease(2.3, 12, Math.abs(x - pathX(z)));
    const hills = ease(33, 153, Math.abs(x)) * (2.2 + Math.sin(x * .016 + z * .012) * .98 + Math.sin(z * .019) * .72);
    const lowFlat = ease(.3, 3.2, bank);
    return (channel + (1 - pathFlat) * (groundTone * lowFlat + hills)) * fade;
  }

  const waterline = -.24;

  function create(T, scene, motion) {
    const root = new T.Group();
    root.name = '水墨轻量 · 问津山域';
    scene.add(root);
    const random = seed(73381);
    const tint = (value) => new T.Color(value);
    const matrix = new T.Matrix4();
    const position = new T.Vector3();
    const orientation = new T.Quaternion();
    const stretch = new T.Vector3();
    const vertical = new T.Vector3(0, 1, 0);
    const euler = new T.Euler();

    class PaintedMesh {
      constructor() {
        this.positions = [];
        this.colors = [];
        this.uv = [];
        this.faces = [];
      }

      patch(columns, rows, sample, flip = false) {
        const origin = this.positions.length / 3;
        for (let j = 0; j <= rows; j += 1) {
          for (let i = 0; i <= columns; i += 1) {
            const [x, y, z, color] = sample(i / columns, j / rows);
            this.positions.push(x, y, -z);
            this.colors.push(color.r, color.g, color.b);
            this.uv.push(i / columns, j / rows);
            if (i === columns || j === rows) continue;
            const a = origin + j * (columns + 1) + i;
            const b = a + columns + 1;
            this.faces.push(...(flip ? [a, b, a + 1, a + 1, b, b + 1] : [a, a + 1, b, a + 1, b + 1, b]));
          }
        }
      }

      mesh(name, mat, parent = root) {
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
        geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
        geometry.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
        geometry.setIndex(this.faces);
        geometry.computeVertexNormals();
        const object = new T.Mesh(geometry, mat);
        object.name = name;
        parent.add(object);
        return object;
      }
    }

    class Repeated {
      constructor(geo, mat, name, shadow = false) {
        this.geo = geo;
        this.mat = mat;
        this.name = name;
        this.shadow = shadow;
        this.items = [];
      }

      at(x, y, z, sx, sy, sz, color, yaw = 0, pitch = 0, roll = 0) {
        position.set(x, y, -z);
        orientation.setFromEuler(euler.set(pitch, yaw, roll));
        stretch.set(sx, sy, sz);
        this.push(color);
      }

      rod(x, y, z, tx, ty, tz, width, color, depth = width) {
        position.set((x + tx) * .5, (y + ty) * .5, -(z + tz) * .5);
        const delta = new T.Vector3(tx - x, ty - y, z - tz);
        orientation.setFromUnitVectors(vertical, delta.clone().normalize());
        stretch.set(width, delta.length(), depth);
        this.push(color);
      }

      push(color) {
        matrix.compose(position, orientation, stretch);
        this.items.push([matrix.clone(), tint(color)]);
      }

      done() {
        const parts = new T.InstancedMesh(this.geo, this.mat, this.items.length);
        parts.name = this.name;
        for (const [i, [transform, color]] of this.items.entries()) {
          parts.setMatrixAt(i, transform);
          parts.setColorAt(i, color);
        }
        parts.castShadow = this.shadow;
        parts.receiveShadow = true;
        parts.computeBoundingSphere();
        root.add(parts);
        return parts;
      }
    }

    const matte = new T.MeshLambertMaterial({ color: 0xffffff });
    const painted = new T.MeshLambertMaterial({ vertexColors: true });
    const twilight = new T.MeshBasicMaterial({ vertexColors: true, fog: true });
    const paper = tint(PAPER);
    const lowMoss = tint(0x768c67);
    const wet = tint(0x587c6b);
    const drab = tint(0x9aa481);
    const soil = tint(0xb2a383);
    const washes = new T.MeshLambertMaterial({ vertexColors: true });
    washes.onBeforeCompile = (program) => {
      program.vertexShader = program.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 inkGround;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ninkGround = (modelMatrix * vec4(transformed, 1.0)).xz;');
      program.fragmentShader = program.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 inkGround;
        float inkMix(vec2 value) {
          return fract(sin(dot(value, vec2(127.17, 311.77))) * 43758.67);
        }
        float washNoise(vec2 value) {
          vec2 i = floor(value);
          vec2 u = fract(value);
          u = u * u * (3.0 - 2.0 * u);
          return mix(mix(inkMix(i), inkMix(i + vec2(1.0,0.0)), u.x),
            mix(inkMix(i + vec2(0.0,1.0)), inkMix(i + vec2(1.0,1.0)), u.x), u.y);
        }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float largeWash = washNoise(inkGround * vec2(.023, .013)) * .65 + washNoise(inkGround * vec2(.057,.028)) * .35;
          float brokenBrush = washNoise(inkGround * vec2(.59, .18));
          float paperTooth = washNoise(inkGround * vec2(2.18, .89));
          float moss = smoothstep(.39, .69, largeWash + brokenBrush * .17 - .075);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.081,.157,.096), moss * .47);
          diffuseColor.rgb *= .87 + brokenBrush * .18 + paperTooth * .12;`);
    };

    function groundTint(x, z) {
      const bank = Math.abs(x - riverX(z)) - channelWidth(z);
      const d = Math.abs(x - pathX(z));
      const brush = ease(-.73, .8, Math.sin(z * .068 + x * .17) * .43 + Math.cos(z * .031 - x * .104) * .57);
      const color = lowMoss.clone().lerp(drab, brush * .69).lerp(wet, .66 * (1 - ease(0, 4, bank)));
      color.lerp(soil, .72 * (1 - ease(1.3, 3.3, d)));
      color.lerp(paper, .05 + .15 * ease(120, DETAIL.x, Math.abs(x)));
      return color;
    }

    function terrain() {
      const sheet = new PaintedMesh();
      const lateral = [0, .5, 1.15, 2.6, 5.2, 8.8, 13, 20, 30, 46, 70, 99, 142, 192, 253, 322, 450, 576, 730];
      for (const side of [-1, 1]) {
        sheet.patch(lateral.length - 1, 424, (u, v) => {
          const z = mix(DETAIL.low, DETAIL.high, v);
          const i = Math.round(u * (lateral.length - 1));
          const x = i === lateral.length - 1 ? side * DETAIL.x : riverX(z) + side * (channelWidth(z) - .4 + lateral[i]);
          return [x, rawHeight(x, z), z, groundTint(x, z)];
        }, side < 0);
      }
      const riverbed = (u, v) => {
        const z = mix(DETAIL.low, DETAIL.high, v);
        const x = riverX(z) + (u * 2 - 1) * (channelWidth(z) - .4);
        return [x, rawHeight(x, z) - .006, z, wet];
      };
      sheet.patch(3, 420, riverbed);
      sheet.mesh('问津山谷 · 手染青苔泥地', washes).receiveShadow = true;

      const track = new PaintedMesh();
      track.patch(8, 520, (u, v) => {
        const z = mix(DETAIL.low + 3, DETAIL.high - 5, v);
        const center = pathX(z);
        const offset = u * 2 - 1;
        const available = Math.abs(center - riverX(z)) - channelWidth(z);
        const width = (1.67 + .17 * Math.sin(z * .3 + u * 8)) * ease(.3, 1.74, available);
        const x = center + width * offset;
        const hue = soil.clone().lerp(paper, (.38 + .15 * Math.sin(z * .16) + .1 * Math.cos(z * .43)) * (1 - offset * offset));
        return [x, rawHeight(x, z) + .064, z, hue];
      });
      track.mesh('石径 · 黄土旧路基', twilight);

      const far = new PaintedMesh();
      const b = motion.BOUNDS;
      const fillers = [[b.minX - 6000, -DETAIL.x, b.minZ - 6000, b.maxZ + 6000],
        [DETAIL.x, b.maxX + 6000, b.minZ - 6000, b.maxZ + 6000], [-DETAIL.x, DETAIL.x, b.minZ - 6000, DETAIL.low],
        [-DETAIL.x, DETAIL.x, DETAIL.high, b.maxZ + 6000]];
      for (const [left, right, near, farEnd] of fillers) {
        far.patch(15, 22, (u, v) => {
          const x = mix(left, right, u);
          const z = mix(near, farEnd, v);
          const waves = .5 + .28 * Math.sin(x * .00053 + z * .00028) + .19 * Math.cos(z * .00084 - x * .00025);
          return [x, -.007, z, drab.clone().lerp(lowMoss, waves * .72)];
        });
      }
      far.mesh('吴越山域 · 淡绿远地', washes);
    }

    function water() {
      const wash = new PaintedMesh();
      wash.patch(6, 581, (u, v) => {
        const z = mix(DETAIL.low, DETAIL.high, v);
        const fade = riverFade(z);
        const x = riverX(z) + (u * 2 - 1) * (channelWidth(z) + .31) * fade;
        return [x, waterline, z, paper];
      });
      const uniforms = T.UniformsUtils.merge([T.UniformsLib.fog, { time: { value: 0 }, jade: { value: tint(0x568a80) },
        celadon: { value: tint(0xa3cabb) }, whiteWash: { value: tint(0xd6dfc4) } }]);
      const shader = new T.ShaderMaterial({
        uniforms, fog: true,
        vertexShader: `
          varying vec2 riverCoords;
          #include <fog_pars_vertex>
          void main() {
            riverCoords = uv;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `
          uniform float time;
          uniform vec3 jade;
          uniform vec3 celadon;
          uniform vec3 whiteWash;
          varying vec2 riverCoords;
          #include <fog_pars_fragment>
          void main() {
            vec2 p = riverCoords;
            float bow = sin(p.x * 24.0 + p.y * 328.0) * 0.8 + 0.35 * sin(p.x * 67.0 + p.y * 1069.0);
            float band = sin(p.y * 18872.0 + bow * 2.12 - time * 1.01);
            float strand = sin(p.x * 42.0 - p.y * 3532.0 + sin(p.y * 818.0) * 0.68);
            float imageWash = sin(p.x * 20.0 + p.y * 904.0) * sin(p.y * 1240.0 - p.x * 21.0);
            float gleam = smoothstep(0.64, 0.998, band) * smoothstep(-0.22, 0.99, strand) * smoothstep(-.38, .87, imageWash);
            float shore = smoothstep(0.77, 1.0, abs(p.x * 2.0 - 1.0));
            vec3 color = mix(jade, celadon, shore * 0.51 + strand * 0.046);
            gl_FragColor = vec4(mix(color, whiteWash, gleam * 0.46 + shore * 0.094), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            #include <fog_fragment>
          }`,
      });
      wash.mesh('烟水 · 玉纹', shader);
      return uniforms.time;
    }

    const rocks = new Repeated(new T.IcosahedronGeometry(.67, 0), matte, '青石小路与水线');
    const pavers = new Repeated(new T.CylinderGeometry(.53, .58, 1, 7), matte, '石径 · 厚片青灰步石');
    const square = new Repeated(new T.BoxGeometry(), matte, '亭榭、界碑和栏杆', true);
    const rods = new Repeated(new T.CylinderGeometry(.49, .62, 1, 5), matte, '梁柱、竹杆和松干', true);
    const pineCrown = new Repeated(new T.IcosahedronGeometry(.66, 0), matte, '青墨松伞');
    const broadLeaf = new T.BufferGeometry();
    broadLeaf.setAttribute('position', new T.Float32BufferAttribute([0, -.56, 0, -.19, 0, .035, 0, .54, 0, .19, .04, -.055, 0, 0, -.08], 3));
    broadLeaf.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]);
    broadLeaf.computeVertexNormals();
    const leaves = new Repeated(broadLeaf, new T.MeshLambertMaterial({ side: T.DoubleSide }), '竹叶与岸边草束');
    const lights = new Repeated(new T.SphereGeometry(.52, 8, 6), new T.MeshLambertMaterial({ emissive: 0xb77b3d, emissiveIntensity: .56 }), '帷檐暖灯');

    function brushes() {
      for (let z = DETAIL.low + 9; z < DETAIL.high - 12; z += 2.9 + random() * 3.1 + (z > 830 ? 3.2 : 0)) {
        const x = pathX(z);
        if (Math.abs(x - riverX(z)) > channelWidth(z) + .73) {
          pavers.at(x + (random() - .5) * .71, rawHeight(x, z) + .075, z, 1.89 + random() * 1.20, .097 + random() * .096,
            .98 + random() * .69, random() < .33 ? 0xc4bca4 : 0xa7aa99, .04 + (random() - .5) * .68);
        }
        for (const side of [-1, 1]) {
          if (random() < .31) continue;
          const sx = riverX(z) + side * (channelWidth(z) + .28 + random() * 1.56);
          const h = .25 + random() ** 2 * 1.64;
          rocks.at(sx, rawHeight(sx, z) + h * .23, z + random() * 1.7, h * (1.05 + random()), h * .8,
            h * (1 + random()), random() < .21 ? 0x777c69 : STONE, random() * TAU, (random() - .5) * .37);
        }
      }
      for (let i = 0; i < 9; i += 1) {
        const z = 30 + i * .68;
        const x = riverX(z) + (i / 8 * 2 - 1) * (channelWidth(z) + .6);
        rocks.at(x, .018 + random() * .11, z - .88, 1.1, .29, .76, STONE, (random() - .5) * .43);
      }
      for (let i = 0; i < 1140; i += 1) {
        const z = mix(-70, 653, random());
        const side = random() < .5 ? -1 : 1;
        const x = i % 3 ? pathX(z) + side * (1.53 + random() ** 2 * 12) : riverX(z) + side * (channelWidth(z) + .91 + random() * 3.5);
        if (Math.abs(x - riverX(z)) < channelWidth(z) + .48) continue;
        const y = rawHeight(x, z);
        const height = .12 + random() * .55;
        leaves.at(x, y + height * .34, z, .29 + height * .24, height, .28 + height * .2,
          i % 5 < 3 ? FERN : MOSS, random() * TAU, (random() - .5) * 1.85, (random() - .5) * 1.13);
      }
    }

    function bamboo(x, z, height, spread) {
      for (let i = 0; i < 9; i += 1) {
        const bx = x + (random() - .5) * spread;
        const bz = z + (random() - .5) * spread;
        const by = rawHeight(bx, bz);
        const tall = height * (.58 + random() * .63);
        const tilt = (random() - .5) * .19;
        const stemColor = i % 3 === 0 ? MOSS : i % 3 === 1 ? FERN : 0x466047;
        for (let j = 0; j < 4; j += 1) {
          const from = j / 4;
          const to = (j + 1) / 4;
          rods.rod(bx + tilt * tall * from, by + tall * from, bz - tilt * tall * from * .32,
            bx + tilt * tall * to, by + tall * to, bz - tilt * tall * to * .32, .101 - .014 * j, stemColor);
          if (j > 0) {
            square.at(bx + tilt * tall * from, by + tall * from + .011, bz - tilt * tall * from * .32,
              .118 - .014 * j, .021, .118 - .014 * j, FERN);
          }
          if (!j) continue;
          const length = .46 + random() * .91;
          const sign = random() > .5 ? 1 : -1;
          const tip = [bx + tilt * tall * to + sign * length, by + tall * (from + .13), bz + length * (random() - .6)];
          rods.rod(bx + tilt * tall * from, by + tall * from, bz - tilt * tall * from * .32, ...tip, .030, FERN);
          for (let k = 0; k < 6; k += 1) {
            const width = .36 + random() * .25;
            leaves.at(tip[0] - sign * k * length * .12, tip[1] - k * .042, tip[2] + (k % 2 ? .16 : -.19),
              width, .23 + random() * .36, width, (k + i) % 4 ? FERN : MOSS, random() * TAU, (k % 2 ? 1.09 : -.79), sign * (.62 + random() * .42));
          }
        }
      }
    }

    function pine(x, z, height, far = false) {
      const y = rawHeight(x, z);
      const drift = (random() - .5) * .27;
      const bend = (random() - .5) * .21;
      rods.rod(x, y, z, x + drift * height * .5, y + height * .51, z + bend * height * .5, height * .037, WOOD);
      if (!far) rods.rod(x + drift * height * .5, y + height * .51, z + bend * height * .5,
        x + drift * height, y + height * .94, z + bend * height, height * .026, WOOD);
      const tiers = far ? 3 : 5;
      for (let i = 0; i < tiers; i += 1) {
        const heading = TAU * i / 3.1 + drift;
        const span = height * (.19 + random() * .17) * (1 - i * .093);
        const cz = z + Math.sin(heading) * span + bend * height * .61;
        const cx = x + Math.cos(heading) * span + drift * height * .58;
        const cy = y + height * (.48 + .42 * i / (tiers - 1));
        if (!far) rods.rod(x + drift * height * .50, cy - height * .15, z + bend * height * .54,
          cx, cy + height * .081, cz, height * .018, WOOD);
        pineCrown.at(cx, cy, cz, span * 2.08, height * .14, span * 1.6, i % 3 ? 0x536e58 : FERN, heading, .05);
        if (!far) pineCrown.at(cx + Math.sin(heading) * span * .37, cy + height * .048, cz + Math.cos(heading) * span * .32,
          span * 1.66, height * .125, span * 1.51, i % 3 ? 0x708168 : 0x65775b, heading, .07);
      }
    }

    function foliage() {
      for (const [x, z, height, spread] of [[-9, -2, 6.4, 5.5], [-13, 13, 9.1, 8], [4.8, 14, 4.15, 2.6], [-15, 48, 8.7, 8],
        [30, 46, 7.7, 10], [26, 65, 8.9, 12], [37, 84, 10.4, 11], [43, 121, 10.1, 14], [-42, 123, 5.3, 8], [39, 329, 9.1, 14]]) {
        bamboo(x, z, height, spread);
      }
      for (const [x, z, h] of [[-14.2, 6.4, 7.7], [12, 25, 5.3], [27.6, 24.1, 7.7], [23, 44, 6.1], [-12, 39, 5.9], [-22, 55, 9.1]]) pine(x, z, h);
      for (let i = 0; i < 230; i += 1) {
        const side = (i % 2) * 2 - 1;
        const z = mix(-330, 2860, random());
        const x = side * (21 + random() ** 1.5 * 228);
        if (Math.abs(x - riverX(z)) < channelWidth(z) + 2.0) continue;
        pine(x, z, 2.9 + random() * 12.6, z > 310 || Math.abs(x) > 85);
      }
    }

    function peaks() {
      const solid = new T.MeshLambertMaterial({ color: 0xffffff, vertexColors: true });
      const types = [];
      function peakGeometry(variant, far) {
        const geometry = new T.BufferGeometry();
        const shape = seed(3274 + variant * 97);
        const columns = far ? 9 : 16;
        const baseProfile = Array.from({ length: columns + 1 }, (_, i) => i === columns ? 1 : .89 + shape() * .24);
        baseProfile[0] = baseProfile[columns] = 1.07;
        const formed = far ? [0, .21, .55, .84, 1] : [0, .11, .23, .40, .55, .73, .88, .98, 1];
        const neck = far ? [1, .72, .47, variant % 2 ? .20 : .13, .001] :
          [1, .85, .68, .62, .55, variant % 2 ? .41 : .30, variant % 2 ? .20 : .13, variant % 3 ? .10 : .038, .001];
        const verts = [];
        const colors = [];
        const faces = [];
        const turn = shape() * TAU;
        const body = tint(0x6b7b6c);
        const stone = tint(0xb4baaa);
        const green = tint(0x829476);
        for (const [j, lift] of formed.entries()) {
          for (let i = 0; i <= columns; i += 1) {
            const theta = TAU * i / columns;
            const r = neck[j] * baseProfile[i] * (1 + Math.sin(theta * 4 + j * .65) * .082 + Math.cos(theta * 7 - j * .41) * .053);
            const offset = lift ** 2 * (.19 + variant * .016);
            const top = lift - Math.sin(theta * 2 + turn) * Math.min(lift * .11, (1 - lift) * .66);
            verts.push(Math.cos(theta) * r + Math.cos(turn) * offset, top, Math.sin(theta) * r + Math.sin(turn) * offset);
            const stripe = .26 + Math.sin(theta * 6 + lift * 3.12) * .19 + Math.cos(theta * 11 + j * .5) * .15;
            const color = body.clone().lerp(stone, clamp(stripe + lift * .43, 0, 1)).lerp(green, .43 * (1 - lift) * Math.sin(theta * 3 + lift * 2) ** 2);
            colors.push(color.r, color.g, color.b);
            if (i === columns || j === formed.length - 1) continue;
            const a = j * (columns + 1) + i;
            const b = a + columns + 1;
            faces.push(a, b, a + 1, a + 1, b, b + 1);
          }
        }
        geometry.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
        geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
        geometry.setIndex(faces);
        geometry.computeVertexNormals();
        return geometry;
      }
      for (let variant = 0; variant < 5; variant += 1) {
        types.push(new Repeated(peakGeometry(variant, false), solid, '青墨柱峰 ' + String(variant + 1)));
      }
      const remote = [0, 1, 2].map((variant) => new Repeated(peakGeometry(variant, true), solid, '远景低模山脉 ' + String(variant + 1)));

      const pigments = [0xc7c6b8, 0x9cac9c, 0xd7cec0, 0x97adab, 0xb6bba8];
      const paintPeak = (x, z, h, w, d, i, far = false) => {
        const lod = far ? remote : types;
        lod[i % lod.length].at(x, -.21, z, w, h, d, pigments[i % pigments.length], TAU * random());
      };
      for (const [i, [x, z, height, width, length]] of [[-89, 191, 77, 26, 36], [-122, 239, 108, 35, 42], [-158, 213, 102, 44, 53],
        [-209, 301, 145, 61, 67], [88, 185, 56, 36, 49], [129, 251, 101, 48, 57], [181, 377, 144, 64, 75],
        [270, 449, 185, 82, 96], [-128, 440, 144, 74, 101], [-252, 568, 207, 85, 90], [114, 609, 114, 45, 57],
        [228, 683, 168, 73, 69], [323, 825, 256, 112, 113], [-177, 851, 203, 102, 100], [-388, 1150, 321, 140, 145],
        [486, 1340, 299, 167, 159], [-173, -104, 78, 60, 74], [154, -176, 98, 76, 78]].entries()) {
        const foreground = 1 - ease(130, 340, Math.abs(z));
        const lateral = x * (1 + foreground * .34);
        const top = height * (1 - foreground * .26);
        paintPeak(lateral, z, top, width, length, i);
        for (let j = 0; j < 5; j += 1) {
          const small = .38 + random() * .28;
          const angle = TAU * (j / 5) + random() * .21;
          paintPeak(lateral + Math.cos(angle) * width * .56, z + Math.sin(angle) * length * .68, top * small,
            width * (.31 + random() * .27), length * (.35 + random() * .32), i + j + 1);
        }
      }
      for (let start = -39000; start < 52400; start += 2100) {
        for (const side of [-1, 1]) {
          const z = start + random() * 1400;
          const x = side * (570 + random() * 2450);
          for (let i = 0; i < 3; i += 1) {
            paintPeak(x + side * i * 420, z + i * 280, 142 + 380 * random(), 136 + random() * 280,
              139 + random() * 340, Math.floor(random() * 5), true);
          }
        }
      }
      for (let latitude = -39500; latitude <= 52000; latitude += 2730) {
        for (let longitude = -39500; longitude <= 39900; longitude += 3555) {
          const x = longitude + (random() - .5) * 2510;
          if (Math.abs(x) < 2150 || random() < .24) continue;
          const z = latitude + (random() - .5) * 2080;
          const index = Math.floor(random() * 5);
          paintPeak(x, z, 347 + random() ** 1.35 * 990, 340 + random() * 530, 390 + random() * 457, index, true);
          if (random() > .62) paintPeak(x + 410, z - 410, 239 + random() * 428, 310 + random() * 415, 321 + random() * 334, index + 1, true);
        }
      }
      [...types, ...remote].forEach((type) => type.done());
    }

    const roof = new PaintedMesh();
    function timberRoof(cx, cy, cz, width, depth, rise, accent = JADE) {
      for (const side of [-1, 1]) {
        const calc = (u, t) => {
          const x = (2 * u - 1) * (width * (.87 + .13 * t));
          const y = cy + rise * (1 - t ** .73) + Math.abs(x / width) ** 5 * (.20 + t * .48);
          return [cx + x, y, cz + depth * t * side];
        };
        roof.patch(36, 9, (u, t) => {
          const joints = .78 + Math.sin(u * TAU * 17) * .17 + Math.cos(t * TAU * 5 - u) * .05;
          const blue = tint(accent).lerp(tint(DARK), .35 * (1 - joints) + (side < 0 ? .22 : .06));
          return [...calc(u, t), blue];
        }, side < 0);
        let previous = null;
        for (let i = 0; i <= 16; i += 1) {
          const at = calc(i / 16, 1);
          at[1] -= .123;
          if (previous) square.rod(...previous, ...at, .21, DARK, .17);
          previous = at;
        }
        const widths = [0, 1];
        for (const edge of widths) {
          let past = null;
          for (let i = 0; i <= 14; i += 1) {
            const at = calc(edge, i / 14);
            if (past) square.rod(...past, ...at, .19, WOOD, .22);
            past = at;
          }
          const turn = calc(edge, 1);
          square.rod(...turn, turn[0] + (edge * 2 - 1) * .45, turn[1] + .27, turn[2] + side * .21, .13, DARK);
        }
      }
      rods.rod(cx - width * .895, cy + rise + .16, cz, cx + width * .895, cy + rise + .16, cz, .26, DARK);
    }

    function teahouse() {
      const { x: cx, z: cz, floor } = TEA;
      const plinth = floor - .119;
      square.at(cx, .575, cz, 10.82, 1.15, 6.55, STONE);
      square.at(cx, plinth, cz, 10.91, .141, 6.51, WOOD);
      for (let k = 0; k < 21; k += 1) {
        const x = cx - 5.05 + k * .49;
        square.at(x, plinth + .084, cz, .458, .07, 6.42, k % 6 ? WOOD : LACQUER);
        for (const side of [-1, 1]) {
          for (let row = 0; row < 3; row += 1) rocks.at(x + (row % 2) * .23, .22 + row * .34, cz + side * 3.27,
            .75, .46, .58, (k + row) % 3 ? STONE : 0x797b69, k * .73 + row * .41);
        }
      }
      for (const dx of [-4.78, -2.39, 0, 2.39, 4.78]) {
        for (const dz of [-2.37, 2.37]) {
          const x = cx + dx;
          const z = cz + dz;
          square.at(x, plinth + .106, z, .48, .21, .44, STONE);
          rods.rod(x, plinth + .2, z, x, 4.13, z, .287, WOOD);
          for (let j = 0; j < 3; j += 1) {
            square.at(x, 3.76 + j * .13, z, .47 + j * .18, .123, .43 + j * .11, j === 1 ? LACQUER : DARK);
          }
          square.rod(x, 3.62, z, x - .43, 3.94, z, .126, WOOD, .17);
        }
      }
      for (const side of [-1, 1]) {
        square.at(cx, 3.89, cz + side * 2.4, 10.88, .28, .262, WOOD);
        for (let i = 0; i < 25; i += 1) {
          if (side === -1 && i > 7 && i < 15) continue;
          const x = cx + i * .41 - 4.9;
          square.at(x, floor + .331, cz + side * 2.79, .10, .69, .105, WOOD);
        }
        if (side === 1) square.at(cx, floor + .663, cz + side * 2.79, 10.20, .12, .145, WOOD);
        else for (const dx of [-3.44, 3.44]) square.at(cx + dx, floor + .663, cz - 2.79, 3.4, .12, .145, WOOD);
      }
      for (const dx of [-3.64, -1.66, 1.66, 3.64]) {
        const x = cx + dx;
        rods.rod(x, 4.08, cz - 2.93, x, 3.63, cz - 2.93, .023, DARK);
        lights.at(x, 3.39, cz - 2.93, .39, .54, .39, EMBER);
        square.at(x, 3.111, cz - 2.93, .052, .14, .05, LACQUER);
      }
      for (const x of [cx - 3.1, cx + 1.12, cx + 3.3]) {
        square.at(x, floor + .68, cz + .56, 1.02, .095, .57, WOOD);
        for (const a of [-.42, .42]) {
          for (const b of [-.21, .21]) square.at(x + a, floor + .33, cz + .56 + b, .071, .71, .073, DARK);
        }
      }
      for (let i = 0; i < 6; i += 1) {
        square.at(cx + 1.5, .061 + i * .214, cz - 5.28 + .405 * i, 2.11, .24, .46, i % 2 ? STONE : PAPER);
      }
      timberRoof(cx, 4.05, cz, 5.72, 3.46, 1.72);
      timberRoof(cx + 1.07, 5.62, cz + .93, 3.38, 1.7, 1.05, 0x66817a);
    }

    function terraces() {
      const plots = new PaintedMesh();
      for (const [x0, z0, side] of [[35, 72, 1], [53, 162, 1], [-36, 117, -1], [44, 492, 1], [-59, 666, -1]]) {
        for (let row = 0; row < 6; row += 1) {
          plots.patch(16, 2, (u, v) => {
            const z = z0 + u * (43 + row * .9) + Math.sin(u * Math.PI) * 8;
            const x = x0 + side * (row * 3.5 + v * 3.23 + Math.sin(u * Math.PI) * (3.9 + row * .4));
            const y = rawHeight(x, z) + row * .29 + .093;
            return [x, y, z, tint(row % 3 === 2 ? FERN : MOSS).lerp(paper, v < .1 ? .27 : .05)];
          }, side > 0);
          const edge = Array.from({ length: 11 }, (_, i) => {
            const u = i / 10;
            const z = z0 + u * (43 + row * .9) + Math.sin(u * Math.PI) * 8;
            const x = x0 + side * (row * 3.5 + Math.sin(u * Math.PI) * (3.9 + row * .4));
            return [x, rawHeight(x, z) + row * .27, z];
          });
          for (let i = 1; i < edge.length; i += 1) {
            square.rod(...edge[i - 1], ...edge[i], .21, STONE, .21);
          }
        }
      }
      plots.mesh('山脚浅碧梯田', painted);
    }

    const labels = [];
    function marker(text, x, y, z, size) {
      if (typeof document === 'undefined') return;
      const art = document.createElement('canvas');
      art.width = 256;
      art.height = 64;
      const ctx = art.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = 'rgba(39, 64, 54, .89)';
      ctx.fillRect(25, 10, 206, 42);
      ctx.strokeStyle = '#d4bc92';
      ctx.strokeRect(25.5, 10.5, 205, 41);
      ctx.font = '600 31px "Noto Serif SC", "Songti SC", SimSun, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f1e4c8';
      ctx.fillText(text, 128, 32);
      const texture = new T.CanvasTexture(art);
      texture.colorSpace = T.SRGBColorSpace;
      const sprite = new T.Sprite(new T.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: true }));
      sprite.position.set(x, y, -z);
      sprite.scale.set(size, size / 4, 1);
      root.add(sprite);
      labels.push([sprite, x, y, z, size]);
    }

    function landmarks() {
      const runes = new Repeated(new T.TorusGeometry(.89, .022, 5, 48), new T.MeshBasicMaterial({ color: 0xf4deb2 }), '山门阵 · 金色环纹');
      const portals = new Repeated(new T.CylinderGeometry(.5, .52, .46, 14), matte, '山门阵 · 青石阵眼', true);
      const crossing = motion.LANDMARKS.find(({ kind }) => kind === 'bridge');
      if (crossing) {
        for (let i = 0; i < 7; i += 1) {
          const x = crossing.x - 2.9 + i * 1.32;
          const h = .14 + Math.sin(i / 6 * Math.PI) * .69;
          square.at(x, h, crossing.z, 1.4, .22, 2.3, STONE);
          for (const side of [-1, 1]) {
            square.at(x, h + .46, crossing.z + side * 1.08, .135, .88, .13, WOOD);
          }
        }
        marker(crossing.name, crossing.x, 2.7, crossing.z, 7);
      }
      for (const { id, name, x, z, kind, radius } of motion.LANDMARKS) {
        if (kind === 'bridge' || kind === 'wall') continue;
        if (kind === 'start') {
          marker(name, TEA.x, 5.7, TEA.z - 1.9, 7.1);
          continue;
        }
        const y = Math.max(rawHeight(x, z), waterline);
        if (kind === 'portal') {
          const extent = radius || 7;
          portals.at(x, y + .09, z, extent * 1.49, .41, extent * 1.49, STONE);
          for (const r of [.48, .64, .83]) {
            runes.at(x, y + .207, z, extent * r, extent * r, .51, EMBER, 0, -Math.PI / 2);
          }
          for (let i = 0; i < 8; i += 1) {
            const angle = i / 8 * TAU;
            const tx = x + Math.cos(angle) * extent * .64;
            const tz = z + Math.sin(angle) * extent * .64;
            square.at(tx, y + .39, tz, .62, .44, .53, DARK, angle);
            lights.at(tx, y + .66, tz, .24, .22, .24, EMBER);
          }
          marker(name, x, y + 2.8, z, 8);
        } else if (kind === 'gate' || kind === 'tower') {
          const scale = z > 4000 || Math.abs(x) > 1000 ? 1.9 : 1.05;
          const high = kind === 'tower' ? 6.3 : 3.8;
          square.at(x, y + .23 * scale, z, 5.4 * scale, .51 * scale, 2.57 * scale, STONE);
          for (const side of [-1, 1]) {
            rods.rod(x + side * 1.91 * scale, y, z, x + side * 1.91 * scale, y + high * scale, z, .279 * scale, LACQUER);
            if (kind === 'tower') square.at(x + side * 1.35 * scale, y + 3.1 * scale, z, .21 * scale, 5.3 * scale, 1.75 * scale, DARK);
            lights.at(x + side * .94 * scale, y + (high - .6) * scale, z - .36, .37 * scale, .51 * scale, .37 * scale, EMBER);
          }
          square.at(x, y + (high - .15) * scale, z, 4.93 * scale, .31 * scale, .28 * scale, WOOD);
          timberRoof(x, y + (high + .03) * scale, z, 2.97 * scale, 1.25 * scale, .83 * scale, 0x697e72);
          marker(name, x, y + (high + 2) * scale, z, 9 * scale);
        } else {
          const tall = z > 4000 ? 10 : kind === 'peak' ? 7.6 : 3.4;
          rocks.at(x, y + .2, z, 2.7 + tall * .15, .64, 2.3, STONE, .12);
          square.at(x, y + tall * .48, z, tall * .34, tall, tall * .17, 0x767b67, -.071);
          square.at(x, y + tall * .54, z - tall * .086, tall * .20, tall * .68, .11, DARK, -.071);
          square.at(x, y + tall * .54, z - tall * .11, tall * .087, tall * .42, .06, BRASS, -.071);
          marker(name, x, y + tall + 1.4, z, tall * 1.64);
        }
        if (id === 'bamboo') bamboo(x, z, 7.3, 6.5);
      }
      runes.done();
      portals.done();
    }

    function earthWalls() {
      for (const obstacle of motion.OBSTACLES) {
        const { x, z, halfX, halfZ, height, name } = obstacle;
        square.at(x, height * .306, z, halfX * 1.94, height * .63, halfZ * 1.87, 0x687b6d);
        for (let i = 0; i < 11; i += 1) {
          const sx = x + halfX * (i / 10 - .5) * 1.89 + (random() - .5) * 4.3;
          for (const side of [-1, 1]) {
            const scale = .76 + random() * .39 + .13 * Math.sin(1.39 * i);
            rocks.at(sx, height * (.42 + random() * .09), z + side * halfZ * (.58 + random() * .25), (halfX / 5.1) * (1 + random() * .38), height * scale,
              halfZ * 1.2, i % 3 === 1 ? 0x9aa18a : 0x7f8a76, .2 * random(), .025 * side, (random() - .5) * .12);
            if (i % 2 === 1) rocks.at(sx - 1.2, height * .19, z + side * (halfZ + 2), 4.5, 5.6 + random() * 1.8, 4.6, MOSS, random() * TAU);
          }
        }
        marker(name, x - halfX * .41, height * .71, z - halfZ * 1.06, 12);
      }
    }

    function mist() {
      const pigments = new Repeated(new T.IcosahedronGeometry(.62, 1), new T.MeshBasicMaterial({
        fog: true, transparent: true, opacity: .20, depthWrite: false,
      }), '山岚远笔');
      for (let band = 0; band < 4; band += 1) {
        for (let i = 0; i < 29; i += 1) {
          const z = -940 + i * (155 + band * 111);
          const x = (i % 2 === 0 ? -1 : 1) * (87 + random() ** .75 * (650 + band * 440));
          const h = 34 + band * 127 + random() * 26;
          const w = 65 + random() * (120 + band * 74);
          pigments.at(x, h, z, w, 4.8 + random() * (9 + band * 2), w * (.78 + random() * .89), 0xf5eddd, random() * TAU);
        }
      }
      const bank = pigments.done();
      bank.renderOrder = 3;
      const high = new Repeated(new T.IcosahedronGeometry(.63, 0), new T.MeshBasicMaterial({
        fog: true, transparent: true, opacity: .21, depthWrite: false,
      }), '高空水墨云带 · 固定世界坐标');
      for (let band = 0; band < 4; band += 1) {
        for (const side of [-1, 1]) {
          for (let i = 0; i < 13; i += 1) {
            const z = -11200 + i * 3080 + random() * 850;
            const x = side * (1450 + random() * (3570 + band * 310));
            const w = 230 + random() * 773;
            high.at(x, 510 + band * (330 + band * 92) + random() * 121, z, w, 26 + random() * 57, w * (1.21 + random() * .73),
              0xf0eddd, random() * TAU, .11);
          }
        }
      }
      const skyBands = high.done();
      skyBands.renderOrder = 3;
      return { bank, skyBands };
    }

    terrain();
    const clock = water();
    brushes();
    foliage();
    peaks();
    teahouse();
    terraces();
    landmarks();
    earthWalls();
    roof.mesh('瓦线、重檐与飞角', new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })).castShadow = true;
    for (const atlas of [rocks, pavers, square, rods, pineCrown, leaves, lights]) atlas.done();
    const clouds = mist();

    function heightAt(x, z) {
      if (Math.abs(x - TEA.x) < 5.35 && Math.abs(z - TEA.z) < 3.22) return TEA.floor;
      if (Math.abs(x - TEA.x - 1.5) < 1.05 && z >= TEA.z - 5.51 && z < TEA.z - 3.22) {
        return .181 + clamp(Math.floor((z - TEA.z + 5.51) / .405), 0, 5) * .214;
      }
      return Math.max(waterline, rawHeight(x, z));
    }

    function update(state, dt, options = {}) {
      if (!options.reducedMotion && Number.isFinite(dt)) clock.value += dt;
      clouds.bank.material.opacity = options.lowPower ? .13 : .20;
      clouds.skyBands.material.opacity = options.lowPower ? .16 : .21;
      for (const [sprite, x, y, z, size] of labels) {
        const distance = Math.hypot(x - state.x, y - state.y, z - state.z);
        sprite.visible = distance < Math.min(465, size * 24);
        sprite.material.opacity = 1 - ease(size * 10, Math.min(465, size * 24), distance);
      }
    }

    return { root, update, heightAt };
  }

  if (typeof window !== 'undefined') window.WuInkWorld = { create };
})();
