(() => {
  'use strict';

  const PI = Math.PI;
  const TAU = 2 * PI;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (n, a, b) => Math.max(a, Math.min(n, b));

  function create(T, scene) {
    const Vec = T.Vector3;
    const bodyRoot = new T.Group();
    bodyRoot.name = '青岚行者';
    scene.add(bodyRoot);

    function fabricTexture() {
      if (typeof document === 'undefined') return null;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 128;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const pixels = ctx.createImageData(128, 128);
      let seed = 379;
      for (let y = 0; y < 128; y += 1) {
        for (let x = 0; x < 128; x += 1) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const weave = (x % 4 === 0 ? 28 : 0) + (y % 3 === 0 ? 22 : 0) + (seed % 17);
          const index = (y * 128 + x) * 4;
          pixels.data[index] = pixels.data[index + 1] = pixels.data[index + 2] = 90 + weave;
          pixels.data[index + 3] = 255;
        }
      }
      ctx.putImageData(pixels, 0, 0);
      const texture = new T.CanvasTexture(canvas);
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
      texture.repeat.set(4, 2);
      return texture;
    }

    const weave = fabricTexture();
    function standard(color, options = {}) {
      return new T.MeshStandardMaterial({ color, roughness: 0.82, ...options });
    }

    const darkLeather = standard(0x302e25, { side: T.DoubleSide });
    const welt = standard(0x4c4536);
    const leatherThread = standard(0x947648);
    const walnut = standard(0x684932);
    const brass = standard(0xb58b54, { metalness: 0.52, roughness: 0.47 });
    const wire = standard(0xc89c64, { metalness: 0.26, roughness: 0.62 });
    const basketMat = standard(0x846b3c);
    const basketHighlight = standard(0xb59a62);
    const rattanDark = standard(0x695330);
    const steel = standard(0x9ab9b6, { metalness: 0.73, roughness: 0.31 });
    const steelEdge = standard(0xd4e6dc, { metalness: 0.59, roughness: 0.34 });
    const swordJade = standard(0x376b56, { metalness: 0.1, roughness: 0.4 });
    const skinShades = [0xce9c7d, 0xdaac8e];
    const eye = standard(0xded8bf);
    const hair = standard(0x211f20, { roughness: 0.71, side: T.DoubleSide });
    const hairLight = standard(0x36312e, { roughness: 0.66, side: T.DoubleSide });
    const hairWarm = standard(0x44382e, { roughness: 0.73, side: T.DoubleSide });
    const hairTie = standard(0x9d5039, { roughness: 0.9, side: T.DoubleSide });
    const hairTieEdge = standard(0xc37f58, { roughness: 0.86, side: T.DoubleSide });
    const pupil = standard(0x251e1a);
    const iris = standard(0x59402c);
    const mouth = standard(0x9a5d54);
    const eyelid = standard(0x8d5d4c);
    const white = standard(0xf4e4c7);
    const rain = standard(0x41443e, { side: T.DoubleSide, bumpMap: weave, bumpScale: 0.006, roughness: 0.97 });
    const rainEdge = standard(0x5b5749, { side: T.DoubleSide });

    function add(parent, geometry, material, point = [0, 0, 0]) {
      const mesh = new T.Mesh(geometry, material);
      mesh.position.set(...point);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }

    function group(parent, point = [0, 0, 0]) {
      const result = new T.Group();
      result.position.set(...point);
      parent.add(result);
      return result;
    }

    function sphere(parent, material, point, scale, segments = 14, stacks = 10) {
      const mesh = add(parent, new T.SphereGeometry(1, segments, stacks), material, point);
      mesh.scale.set(...scale);
      return mesh;
    }

    function box(parent, material, point, dim) {
      return add(parent, new T.BoxGeometry(...dim), material, point);
    }

    function tube(parent, material, points, radius, segmentCount = 14, closed = false, sides = 5) {
      const path = new T.CatmullRomCurve3(points.map((p) => new Vec(...p)), closed, 'centripetal');
      return add(parent, new T.TubeGeometry(path, segmentCount, radius, sides, closed), material);
    }

    function geometry(positions, indices, uvs) {
      const result = new T.BufferGeometry();
      result.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      if (uvs) result.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      if (indices) result.setIndex(indices);
      result.computeVertexNormals();
      return result;
    }

    // Each connected ring describes a horizontal profile with separate front and back mass.
    function loft(parent, material, rows, { sides = 24, flutes = 0, span = TAU, start = 0, sculpt = null } = {}) {
      const vertex = [];
      const uv = [];
      const index = [];
      for (let ring = 0; ring < rows.length; ring += 1) {
        const [y, width, front, back, x0 = 0, z0 = 0] = rows[ring];
        for (let column = 0; column <= sides; column += 1) {
          const theta = start + column / sides * span;
          const cosine = Math.cos(theta);
          const sine = Math.sin(theta);
          const fold = 1 + flutes * (0.58 * Math.cos(theta * 7 + ring * 0.33) + 0.42 * Math.cos(theta * 11 - ring * 0.19));
          const point = [x0 + sine * width * fold, y, z0 - cosine * (cosine >= 0 ? front : back) * fold];
          vertex.push(...(sculpt ? sculpt(point, ring, theta) : point));
          uv.push(column / sides, y * 2);
          if (ring === rows.length - 1 || column === sides) continue;
          const i = ring * (sides + 1) + column;
          index.push(i, i + sides + 1, i + 1, i + 1, i + sides + 1, i + sides + 2);
        }
      }
      return add(parent, geometry(vertex, index, uv), material);
    }

    function band(parent, material, path, widths, normal = [0, 0, 1], steps = 20) {
      const spline = new T.CatmullRomCurve3(path.map((p) => new Vec(...p)));
      const direction = new Vec(...normal);
      const position = [];
      const uv = [];
      const index = [];
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const point = spline.getPoint(t);
        const along = t * (widths.length - 1);
        const j = Math.min(widths.length - 2, Math.floor(along));
        const half = lerp(widths[j], widths[j + 1], along - j) / 2;
        const across = new Vec().crossVectors(spline.getTangent(t), direction).normalize().multiplyScalar(half);
        position.push(...point.clone().sub(across).toArray(), ...point.clone().add(across).toArray());
        uv.push(0, t, 1, t);
        if (i < steps) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
      }
      return add(parent, geometry(position, index, uv), material);
    }

    function strip(parent, material, rows, face, folds = 0.018) {
      const steps = 20;
      const positions = [];
      const index = [];
      const uv = [];
      const edgeL = [];
      const edgeR = [];
      for (let i = 0; i < rows.length; i += 1) {
        const [y, x, width, z, flare = 0] = rows[i];
        for (let j = 0; j <= steps; j += 1) {
          const fraction = j / steps;
          const d = fraction * 2 - 1;
          const point = [x + width * d, y + flare * d * d, z - face * (0.042 * d * d - folds * Math.cos(d * 11 + i * 0.7))];
          positions.push(...point);
          uv.push(fraction, y * 2);
          if (j === 0) edgeL.push(point);
          if (j === steps) edgeR.push(point);
          if (i === rows.length - 1 || j === steps) continue;
          const k = i * (steps + 1) + j;
          index.push(k, k + 1, k + steps + 1, k + 1, k + steps + 2, k + steps + 1);
        }
      }
      add(parent, geometry(positions, index, uv), material);
      return [edgeL, edgeR];
    }

    function materials(female) {
      const cloth = (color, amount = 0.004) => standard(color, { side: T.DoubleSide, bumpMap: weave, bumpScale: amount });
      return {
        skin: standard(skinShades[Number(female)]),
        ear: standard(female ? 0xc7907c : 0xb8806d),
        tunic: cloth(female ? 0x438578 : 0x367f74),
        tunicDark: cloth(female ? 0x276052 : 0x26594e),
        light: cloth(female ? 0xe0d9b7 : 0xd9d9ba),
        collar: cloth(0xc9bb94),
        hem: cloth(0x9c9b70),
        trouser: cloth(0x454e43),
        sash: cloth(0xa76842),
        sashLight: cloth(0xc68b58),
        thread: cloth(0xcfbe83, 0.002)
      };
    }

    function eyes(head, mat, female) {
      const radius = 0.021;
      function faceZ(x, y) {
        const width = y < 0.05 ? lerp(0.083, 0.081, clamp((y - 0.025) / 0.025, 0, 1)) : 0.0815;
        const depth = 0.089 - Math.abs(y - 0.05) * (y < 0.05 ? 0.2 : 0.11);
        const socket = Math.exp(-Math.pow((y - 0.044) / 0.013, 2)) * Math.exp(-Math.pow((Math.abs(x) - 0.034) / 0.026, 2)) * 0.009;
        return -depth * Math.sqrt(Math.max(0.13, 1 - Math.pow(x / width, 2))) + socket;
      }
      for (const sign of [-1, 1]) {
        const x0 = sign * 0.0332;
        const level = 0.042;
        function point(t, lower) {
          const arc = Math.sin(t * PI);
          const width = (t * 2 - 1) * radius;
          const x = x0 + sign * width;
          const y = level + (t - 0.5) * 0.0045 + (lower ? -0.0037 : 0.0050) * arc;
          return [x, y, faceZ(x, y) - 0.0014 - arc * 0.0038];
        }
        const curveTop = Array.from({ length: 10 }, (_, i) => point(i / 9, false));
        const curveBottom = Array.from({ length: 10 }, (_, i) => point(i / 9, true));
        const patch = [...curveTop, ...curveBottom.slice().reverse()];
        const vertex = [];
        for (let i = 1; i < patch.length - 1; i += 1) {
          const tri = [patch[0], patch[i], patch[i + 1]];
          vertex.push(...(sign > 0 ? tri.reverse() : tri).flat());
        }
        const cornea = add(head, geometry(vertex), eye);
        cornea.material.side = T.DoubleSide;
        const eyeDepth = faceZ(x0, level) - 0.00615;
        const colored = sphere(head, iris, [x0, level, eyeDepth], [0.0065, 0.00455, 0.00175], 12, 7);
        const center = sphere(head, pupil, [x0, level + 0.00015, eyeDepth - 0.0015], [0.00355, 0.0042, 0.0011], 10, 6);
        colored.rotation.y = center.rotation.y = -sign * 0.32;
        sphere(head, white, [x0 - 0.002, level + 0.0014, eyeDepth - 0.0021], [0.0013, 0.0012, 0.0006], 8, 5);
        tube(head, hair, curveTop, female ? 0.00125 : 0.00105, 10);
        tube(head, eyelid, curveBottom.slice(1, -1), 0.00072, 8);
        const brow = [[0.0128, 0.060], [0.031, female ? 0.067 : 0.065], [0.047, 0.066], [0.0568, 0.0612]]
          .map(([x, y]) => [sign * x, y, faceZ(x, y) - 0.0024]);
        band(head, hairLight, brow, female ? [0.0026, 0.0045, 0.0032, 0.0008] : [0.0037, 0.0068, 0.0041, 0.0012]);
      }

      const nose = [
        [0.004, 0.011, 0.013, 0.005, 0, -0.0765],
        [0.009, 0.015, 0.019, 0.004, 0, -0.0775],
        [0.015, 0.010, 0.026, 0.006, 0, -0.077],
        [0.024, 0.0085, 0.018, 0.005, 0, -0.0765],
        [0.038, 0.007, 0.012, 0.005, 0, -0.0765],
        [0.054, 0.0079, 0.002, 0.003, 0, -0.078]
      ];
      loft(head, mat.skin, nose, { sides: 18 });
      for (const sign of [-1, 1]) {
        sphere(head, eyelid, [sign * 0.0086, 0.0069, -0.091], [0.003, 0.0012, 0.0012]);
        sphere(head, mat.skin, [sign * 0.012, 0.0116, -0.086], [0.005, 0.0045, 0.006]);
      }
      const lips = [[-0.020, -0.0142, -0.0795], [-0.009, -0.0124, -0.0844], [0, -0.014, -0.0859],
        [0.009, -0.0125, -0.0845], [0.0198, -0.0144, -0.0795]];
      band(head, mouth, lips, female ? [0.001, 0.0051, 0.0047, 0.0051, 0.001] : [0.0008, 0.0034, 0.0032, 0.0034, 0.0008], [0, 0, 1], 14);
      const seam = lips.map(([x, y, z]) => [x, y, z - 0.00075]);
      tube(head, eyelid, seam, 0.0007, 10);
      band(head, mat.skin, [[-0.012, -0.0179, -0.083], [0, -0.0191, -0.0858], [0.012, -0.0179, -0.083]], [0.001, 0.0028, 0.001]);
    }

    function makeHead(parent, mat, female) {
      const head = group(parent, [0, 1.621, -0.006]);
      loft(head, mat.skin, [
        [-0.079, 0.047, 0.044, 0.039, 0, 0.015], [-0.055, 0.053, 0.059, 0.052, 0, 0.012],
        [-0.043, female ? 0.043 : 0.049, 0.071, 0.065, 0, 0.004], [-0.025, female ? 0.059 : 0.067, 0.078, 0.072],
        [0.002, 0.076, 0.079, 0.079], [0.025, 0.083, 0.084, 0.082], [0.050, 0.081, 0.089, 0.086],
        [0.077, 0.082, 0.086, 0.09], [0.1, 0.071, 0.073, 0.079], [0.126, 0.05, 0.059, 0.060],
        [0.142, 0.012, 0.025, 0.025], [0.146, 0, 0, 0]
      ], { sides: 48, sculpt: ([x, y, z]) => {
        const eyes = Math.exp(-Math.pow((y - 0.044) / 0.013, 2)) * Math.exp(-Math.pow((Math.abs(x) - 0.034) / 0.026, 2));
        const cheeks = Math.exp(-Math.pow((y - 0.018) / 0.013, 2)) * Math.exp(-Math.pow((Math.abs(x) - 0.051) / 0.016, 2));
        if (z < -0.044) z += eyes * 0.009 - cheeks * 0.009;
        return [x, y, z];
      } });
      for (const sign of [-1, 1]) {
        const ear = sphere(head, mat.skin, [sign * 0.078, 0.020, 0.006], [0.014, 0.027, 0.013]);
        ear.rotation.z = -sign * 0.22;
        sphere(head, mat.ear, [sign * 0.087, 0.02, -0.001], [0.007, 0.0185, 0.006]);
        if (female) {
          sphere(head, brass, [sign * 0.0905, -0.001, 0.0008], [0.0042, 0.0042, 0.0042]);
          tube(head, wire, [[sign * 0.09, -0.002, 0.002], [sign * 0.093, -0.03, 0.001]], 0.0011, 4);
          sphere(head, swordJade, [sign * 0.093, -0.032, 0.001], [0.0048, 0.0081, 0.0047]);
        }
      }
      eyes(head, mat, female);
      loft(head, hair, [
        [0.047, 0.086, 0.088, 0.099, 0, 0.005], [0.093, 0.087, 0.084, 0.096, 0, 0.000],
        [0.121, 0.082, 0.077, 0.093, 0, 0.006], [0.145, 0.067, 0.057, 0.081, 0, 0.007],
        [0.159, 0.048, 0.044, 0.065, 0, 0.012], [0.171, 0.025, 0.030, 0.035, 0, 0.018],
        [0.176, 0, 0, 0, 0, 0.019]
      ], { sides: 40, flutes: 0.035, sculpt: ([x, y, z], level, theta) => {
        if (!level) {
          const front = Math.cos(theta);
          y += front > 0 ? 0.045 * Math.pow(front, 1.9) : front * (female ? 0.088 : 0.071);
          y += Math.sin(theta * 5) * 0.006;
        }
        return [x, y, z];
      } });
      const knot = group(head, [female ? -0.022 : 0, female ? 0.152 : 0.174, female ? 0.064 : 0.034]);
      sphere(knot, hair, [0, 0, 0], female ? [0.056, 0.034, 0.042] : [0.035, 0.034, 0.033], 20, 11);
      for (let i = -2; i <= 2; i += 1) {
        const q = i * 0.0107;
        tube(knot, i % 2 ? hairWarm : hairLight, [[q, -0.022, -0.013], [q + 0.01, 0.016, -0.023], [q + 0.005, 0.028, 0.004],
          [q - 0.009, 0.014, 0.026], [q - 0.003, -0.012, 0.024]], 0.0018, 12);
      }
      tube(knot, mat.sash, [[-0.027, -0.006, 0], [0, -0.012, -0.028], [0.028, -0.006, 0], [0, -0.009, 0.028]], 0.0041, 18, true);
      if (female) {
        tube(knot, brass, [[-0.081, -0.005, 0.008], [0, 0.006, -0.003], [0.055, 0.005, -0.018]], 0.0028, 8);
        sphere(knot, swordJade, [-0.078, -0.002, 0.007], [0.008, 0.012, 0.005]);
        sphere(knot, brass, [0.056, 0.006, -0.018], [0.005, 0.0084, 0.0048]);
      }
      for (const sign of [-1, 1]) {
        let sweep = sign < 0 ? 1.1 : 0.67;
        if (female) sweep = sign < 0 ? 0.70 : 1.0;
        for (let i = 0; i < 3; i += 1) {
          const sep = (i - 1) * 0.013;
          const bang = [[sign * 0.021 + sep, 0.153, -0.041], [sign * 0.046 + sep, 0.128, -0.074],
            [sign * (0.057 + 0.008 * i), 0.073 + i * 0.009, -0.082 + i * 0.007], [sign * (0.070 + 0.005 * i), (0.012 + i * 0.015) * sweep, -0.068 + i * 0.005]];
          band(head, i === 1 ? hairLight : hair, bang, [0.015, 0.021, 0.010, 0.0005]);
          const topSweep = [[sign * (0.019 + i * 0.008), 0.159, -0.032 + i * 0.02], [sign * 0.058, 0.143, -0.001 + i * 0.024],
            [sign * 0.075, 0.106, 0.028 + i * 0.014], [sign * 0.053, 0.066, 0.077]];
          tube(head, i % 2 ? hairWarm : hairLight, topSweep, 0.0011, 10);
        }
      }
      const fall = group(head, [0, 0.077, 0.076]);
      for (let i = 0; i < 4; i += 1) {
        const s = (i - 1.5) * 0.012;
        const length = (female ? 0.172 : 0.127) * (1.05 - 0.11 * Math.abs(i - 2));
        const path = [[s * 0.6, 0, 0], [s * 1.11, -0.057, 0.024], [s * 0.92, -length * 0.72, 0.043],
          [s * 0.65 + 0.009, -length, 0.046]];
        band(fall, i % 3 ? hair : hairLight, path, [0.024, 0.024, 0.016, 0.0004]);
        tube(fall, hairLight, path.map(([x, y, z]) => [x, y, z + 0.0018]), 0.001, 12);
      }
      if (female) {
        braid(fall);
        for (const sign of [-1, 1]) {
          const draw = [[-0.017, 0.016, 0.028], [-0.061 + sign * 0.019, -0.019, 0.027],
            [-0.088 + sign * 0.014, -0.071, 0.045], [-0.107 + sign * 0.017, -0.151 - sign * 0.019, 0.035]];
          band(knot, hairTie, draw, [0.013, 0.023, 0.019, 0.005], [0, 0, 1], 17);
        }
      }
      return { head, fall };
    }

    function braid(fall) {
      const plait = group(fall);
      plait.name = '三股远行长辫';
      const samples = 96;
      const sides = 7;
      const spine = new T.CatmullRomCurve3([
        [-0.022, 0.069, 0.030], [-0.074, 0.019, 0.032], [-0.101, -0.069, 0.007], [-0.135, -0.130, -0.047],
        [-0.150, -0.204, -0.166], [-0.129, -0.312, -0.218], [-0.111, -0.468, -0.215],
        [-0.093, -0.61, -0.209], [-0.108, -0.788, -0.210]
      ].map((p) => new Vec(...p)));
      const forward = new Vec(0, 0, 1);
      for (let strand = 0; strand < 3; strand += 1) {
        const positions = [];
        const indices = [];
        const glint = [];
        for (let i = 0; i <= samples; i += 1) {
          const u = i / samples;
          const at = spine.getPointAt(u);
          const tangent = spine.getTangentAt(u);
          const across = new Vec().crossVectors(tangent, forward).normalize();
          const depth = new Vec().crossVectors(tangent, across).normalize();
          const pulse = TAU * (u * 7.3 + strand / 3);
          const taper = lerp(1.13, 0.22, u);
          at.addScaledVector(across, 0.016 * taper * Math.cos(pulse));
          at.addScaledVector(depth, 0.014 * taper * Math.sin(pulse));
          glint.push(at.clone().addScaledVector(depth, 0.0097 * taper).toArray());
          for (let j = 0; j < sides; j += 1) {
            const a = (j / sides) * TAU;
            const point = at.clone().addScaledVector(across, 0.013 * taper * Math.cos(a)).addScaledVector(depth, 0.0115 * taper * Math.sin(a));
            positions.push(...point.toArray());
            if (i === samples) continue;
            const p = i * sides + j;
            const q = i * sides + (j + 1) % sides;
            indices.push(p, q, p + sides, q, q + sides, p + sides);
          }
        }
        add(plait, geometry(positions, indices), strand === 1 ? hairLight : hair);
        tube(plait, hairWarm, glint, 0.00087, 95, false, 4);
      }
      const wrap = spine.getPointAt(0.85);
      const knot = group(plait, wrap.toArray());
      tube(knot, hairTie, [[-0.012, 0, 0], [0, -0.003, -0.012], [0.012, 0.001, 0], [0, 0.003, 0.010]], 0.0041, 15, true);
      for (const sign of [-1, 1]) {
        const loop = [[0, 0, -0.007], [sign * 0.033, 0.024, -0.014], [sign * 0.034, 0.001, -0.019], [sign * 0.023, -0.008, -0.018], [0, 0, -0.011]];
        band(knot, hairTie, loop, [0.008, 0.011, 0.011, 0.006, 0.005], [0, 0, 1], 14);
        const ends = [[0, 0, -0.011], [sign * 0.018, -0.043, -0.022],
          [sign * 0.026, -0.092 + sign * 0.016, -0.016], [sign * 0.030, -0.124 + sign * 0.017, -0.024]];
        band(knot, hairTie, ends, [0.009, 0.018, 0.019, 0.005], [0, 0, 1], 13);
        tube(knot, hairTieEdge, ends.map(([x, y, z]) => [x + 0.003, y, z - 0.001]), 0.0011, 12);
      }
    }

    function arm(root, side, mat, female) {
      const upper = group(root, [side * (female ? 0.178 : 0.193), 1.415, 0.009]);
      if (female) upper.scale.x = 0.84;
      loft(upper, mat.tunic, [
        [-0.278, 0.057, 0.063, 0.058, side * 0.019, 0.006], [-0.24, 0.083, 0.086, 0.072, side * 0.018, 0.005],
        [-0.183, 0.088, 0.091, 0.082, side * 0.014], [-0.112, 0.094, 0.090, 0.078, side * 0.013],
        [-0.043, 0.082, 0.081, 0.079, side * 0.007], [0.028, 0.057, 0.067, 0.07], [0.063, 0.017, 0.025, 0.028]
      ], { flutes: 0.075, sides: 24 });
      loft(upper, mat.tunicDark, [[-0.28, 0.058, 0.064, 0.059, side * 0.019], [-0.247, 0.079, 0.082, 0.074, side * 0.018]], { sides: 20 });
      const elbow = group(upper, [side * 0.017, -0.251, 0.002]);
      loft(elbow, mat.light, [
        [-0.249, 0.037, 0.035, 0.035], [-0.213, 0.047, 0.047, 0.044], [-0.177, 0.051, 0.054, 0.052, side * 0.006],
        [-0.12, 0.057, 0.057, 0.054, side * 0.006], [-0.066, 0.067, 0.072, 0.066, side * 0.004],
        [-0.034, 0.073, 0.074, 0.070], [0.025, 0.063, 0.065, 0.059]
      ], { sides: 24, flutes: 0.10 });
      if (female) {
        loft(elbow, mat.collar, [[-0.199, 0.051, 0.056, 0.053], [-0.187, 0.053, 0.057, 0.054], [-0.172, 0.052, 0.056, 0.055]], { sides: 23 });
        loft(elbow, mat.light, [[-0.190, 0.054, 0.058, 0.056], [-0.185, 0.054, 0.058, 0.056]], { sides: 23 });
      }
      loft(elbow, welt, [[-0.257, 0.041, 0.043, 0.044], [-0.195, 0.05, 0.051, 0.052], [-0.184, 0.049, 0.045, 0.045]], { sides: 20 });
      for (let i = 0; i < 3; i += 1) {
        const y = -0.246 + i * 0.018;
        const x = 0.041 + i * 0.002;
        tube(elbow, leatherThread, [[-x, y, 0], [-0.013, y + 0.013, -0.044], [0.012, y + 0.01, -0.046], [x, y, 0]], 0.0021, 13);
      }
      const wrist = group(elbow, [0, -0.252, -0.001]);
      sphere(wrist, mat.skin, [0, -0.042, 0.004], [0.030, 0.052, 0.026], 16, 10);
      const thumb = sphere(wrist, mat.skin, [-side * 0.0245, -0.043, -0.011], [0.011, 0.029, 0.012], 12, 8);
      thumb.rotation.z = -side * 0.39;
      for (let i = 0; i < 4; i += 1) {
        const x = side * (i - 1.5) * 0.011;
        const finger = sphere(wrist, mat.skin, [x, -0.081 - (1.5 - Math.abs(i - 1.4)) * 0.003, -0.002], [0.0078, 0.019, 0.010], 10, 7);
        finger.rotation.x = 0.40;
      }
      return { upper, elbow, wrist };
    }

    function leg(root, side, mat) {
      const hip = group(root, [side * 0.087, 0.899, 0.007]);
      loft(hip, mat.trouser, [
        [-0.44, 0.066, 0.069, 0.060], [-0.403, 0.08, 0.073, 0.066, side * 0.004],
        [-0.312, 0.088, 0.085, 0.078, side * 0.009], [-0.195, 0.100, 0.097, 0.088, side * 0.005],
        [-0.065, 0.105, 0.109, 0.105], [0.046, 0.079, 0.086, 0.093]
      ], { flutes: 0.095 });
      const knee = group(hip, [0, -0.414, -0.006]);
      loft(knee, mat.trouser, [[-0.366, 0.046, 0.046, 0.041], [-0.258, 0.048, 0.045, 0.046], [-0.176, 0.063, 0.060, 0.059],
        [-0.11, 0.070, 0.065, 0.070], [-0.053, 0.075, 0.075, 0.065], [0.037, 0.076, 0.070, 0.063]], { flutes: 0.088 });
      loft(knee, darkLeather, [[-0.389, 0.046, 0.050, 0.046], [-0.3, 0.053, 0.051, 0.05], [-0.218, 0.057, 0.063, 0.058],
        [-0.144, 0.061, 0.062, 0.06]], { sides: 22 });
      loft(knee, welt, [[-0.161, 0.063, 0.064, 0.062], [-0.132, 0.062, 0.066, 0.064]], { sides: 22 });
      for (let i = 0; i < 4; i += 1) {
        const y = -0.163 - i * 0.051;
        tube(knee, leatherThread, [[-0.059, y, 0.008], [-0.026, y - 0.024, -0.060], [0.031, y - 0.046, -0.057], [0.053, y - 0.056, 0.001]], 0.0026, 14);
        tube(knee, leatherThread, [[0.059, y, 0.008], [0.026, y - 0.026, -0.061], [-0.028, y - 0.036, -0.06], [-0.052, y - 0.048, 0.004]], 0.0024, 14);
      }
      const ankle = group(knee, [0, -0.386, 0.002]);
      loft(ankle, darkLeather, [[-0.088, 0.059, 0.104, 0.051, 0, -0.018], [-0.067, 0.06, 0.114, 0.055, 0, -0.015],
        [-0.042, 0.056, 0.10, 0.054, 0, -0.013], [-0.011, 0.047, 0.063, 0.051, 0, -0.007], [0.027, 0.042, 0.043, 0.045]], { sides: 30 });
      loft(ankle, welt, [[-0.09, 0, 0, 0, 0, -0.018], [-0.088, 0.061, 0.107, 0.052, 0, -0.018], [-0.073, 0.061, 0.116, 0.055, 0, -0.015]], { sides: 30 });
      tube(ankle, leatherThread, [[-0.041, -0.044, -0.056], [-0.036, -0.056, -0.099], [0, -0.059, -0.116],
        [0.034, -0.056, -0.098], [0.043, -0.045, -0.057]], 0.00235, 14);
      return { hip, knee, ankle };
    }

    function belt(root, mat, waist) {
      loft(root, darkLeather, [[0.965, waist + 0.019, 0.121, 0.111], [1.034, waist + 0.018, 0.118, 0.114], [1.058, waist + 0.017, 0.12, 0.119]], { sides: 32 });
      loft(root, mat.sash, [[0.976, waist + 0.025, 0.127, 0.120], [1.01, waist + 0.026, 0.126, 0.118], [1.029, waist + 0.024, 0.126, 0.12]], { sides: 32, flutes: 0.022 });
      for (const side of [-1, 1]) {
        const cord = Array.from({ length: 14 }, (_, i) => {
          const angle = i * TAU / 14;
          return [(waist + 0.027) * Math.sin(angle), 1.002 + side * 0.018 + 0.006 * Math.cos(angle + 0.43), -0.129 * Math.cos(angle)];
        });
        tube(root, mat.sashLight, cord, 0.0042, 24, true, 6);
      }
      const plate = group(root, [0.097, 1.011, -0.123]);
      plate.rotation.y = -0.3;
      box(plate, walnut, [0, 0, 0], [0.068, 0.049, 0.011]);
      tube(plate, brass, [[-0.025, -0.018, -0.008], [-0.027, 0.016, -0.008], [0.023, 0.019, -0.008], [0.027, -0.016, -0.008]], 0.0032, 18, true);
      sphere(plate, swordJade, [0.001, 0.002, -0.009], [0.016, 0.010, 0.0048], 16, 9);
      const ties = group(root, [0.121, 1.006, -0.131]);
      const knot = sphere(ties, mat.sash, [0, 0.013, -0.001], [0.033, 0.02, 0.019]);
      knot.rotation.z = 0.64;
      for (const sign of [-1, 1]) {
        const tail = [[0, 0.017, -0.005], [0.06 + sign * 0.018, -0.046, -0.029], [0.07 + sign * 0.026, -0.175, -0.045],
          [0.08 + sign * 0.052, sign < 0 ? -0.295 : -0.244, -0.044]];
        band(ties, mat.sash, tail, [0.02, 0.044, 0.034, 0.009]);
        tube(ties, mat.sashLight, tail.map(([x, y, z]) => [x + 0.009, y, z - 0.002]), 0.0017, 16);
      }
      return ties;
    }

    function embroidery(panel, mat, side) {
      for (let i = 0; i < 3; i += 1) {
        const x = side * (0.095 + i * 0.038);
        const y = -0.48 + i * 0.022;
        const z = -0.174 - i * 0.004;
        tube(panel, mat.thread, [[x - 0.019, y - 0.031, z + 0.005], [x - 0.018, y + 0.003, z], [x - 0.001, y + 0.038, z],
          [x + 0.012, y + 0.062, z + 0.003]], 0.0017, 11);
        for (const direction of [-1, 1]) {
          band(panel, mat.hem, [[x - 0.012, y + 0.002, z - 0.001], [x - 0.009 + direction * 0.012, y + 0.024, z - 0.003],
            [x - 0.006 + direction * 0.026, y + 0.043, z + 0.005]], [0.001, 0.008, 0.0008], [0, 0, 1], 7);
        }
      }
    }

    function skirts(root, mat, female) {
      const cloth = [];
      for (const face of [-1, 1]) {
        for (const side of [-1, 1]) {
          const panel = group(root, [0, 1.02, 0]);
          const drops = female ? 0.098 : 0;
          const rows = [
            [0, side * 0.077, 0.075, face * 0.127, 0], [-0.085, side * 0.085, 0.098, face * 0.131, 0],
            [-0.17, side * 0.098, 0.101, face * 0.149, 0.007], [-0.26, side * 0.114, 0.113, face * 0.160, 0.009],
            [-0.36, side * 0.124, 0.118, face * 0.159, 0.013], [-0.49 - drops * 0.6, side * 0.146, 0.128, face * 0.172, 0.019],
            [-0.563 - drops, side * 0.163, 0.142, face * 0.177, 0.045]
          ];
          strip(panel, mat.light, rows.map(([y, x, w, z, f], i) => [y - Math.max(0, i - 2) * 0.018, x, w + 0.019, z - face * 0.012, f]), face, 0.017);
          const outer = rows.map(([y, x, w, z, f]) => [y, x, w, z + face * 0.011, f]);
          const edges = strip(panel, face < 0 ? mat.tunic : mat.tunicDark, outer, face, 0.012);
          for (const edge of edges) tube(panel, mat.hem, edge, 0.0035, 20);
          strip(panel, mat.hem, [
            [outer.at(-1)[0] + 0.029, ...outer.at(-1).slice(1)], outer.at(-1)
          ], face, 0.012);
          if (face < 0) embroidery(panel, mat, side);
          cloth.push({ panel, sign: side, face });
        }
      }
      return cloth;
    }

    function gourd(root, mat) {
      const kit = group(root, [-0.183, 0.968, -0.067]);
      loft(kit, walnut, [
        [-0.188, 0.014, 0.012, 0.011], [-0.176, 0.046, 0.039, 0.039], [-0.144, 0.055, 0.047, 0.045],
        [-0.107, 0.047, 0.041, 0.042], [-0.082, 0.023, 0.023, 0.023], [-0.059, 0.035, 0.032, 0.031],
        [-0.035, 0.033, 0.027, 0.027], [-0.020, 0.016, 0.015, 0.015], [-0.005, 0.015, 0.015, 0.015]
      ], { sides: 24 });
      loft(kit, brass, [[-0.018, 0.017, 0.016, 0.016], [-0.007, 0.017, 0.016, 0.016], [0, 0.015, 0.014, 0.014]], { sides: 16 });
      tube(kit, mat.sashLight, [[0.007, 0.073, 0.01], [-0.015, 0.038, -0.022], [-0.032, -0.076, 0.003], [0.001, -0.081, 0.031], [0.029, -0.069, 0.002], [0.009, 0.026, -0.03]], 0.0037, 20);
      return kit;
    }

    function medicineBasket(root, mat, female) {
      const basket = group(root, [female ? -0.067 : -0.078, 1.15, 0.229]);
      basket.rotation.z = -0.11;
      const rows = [[-0.20, 0.064, 0.056, 0.056], [-0.184, 0.109, 0.070, 0.071], [-0.10, 0.126, 0.092, 0.093],
        [0.03, 0.136, 0.107, 0.103], [0.114, 0.134, 0.099, 0.101]];
      loft(basket, basketMat, rows, { sides: 28, flutes: 0.047 });
      for (let i = 0; i < 13; i += 1) {
        const y = -0.185 + 0.024 * i;
        const horizontal = lerp(0.111, 0.14, Math.sin(i / 12 * PI * 0.48));
        const depth = lerp(0.072, 0.108, Math.sin(i / 12 * PI * 0.51));
        const loop = Array.from({ length: 16 }, (_, j) => {
          const theta = j * TAU / 16;
          return [horizontal * Math.sin(theta), y + 0.0034 * Math.sin(theta * 8 + i * PI), -depth * Math.cos(theta)];
        });
        tube(basket, i % 4 === 0 ? rattanDark : basketHighlight, loop, i === 12 ? 0.006 : 0.0027, 21, true, 4);
      }
      for (let i = 0; i < 12; i += 1) {
        const theta = i * TAU / 12;
        tube(basket, i % 3 ? basketMat : rattanDark, rows.map(([y, w, d]) => [(w + 0.006) * Math.sin(theta), y, -(d + 0.008) * Math.cos(theta)]), 0.0037, 10, false, 4);
      }
      sphere(basket, mat.light, [0, 0.114, 0], [0.126, 0.034, 0.092]);
      const stem = standard(0x65784b);
      const leaf = standard(0x648360, { side: T.DoubleSide });
      for (let i = 0; i < 7; i += 1) {
        const f = i - 3;
        const rootPoint = [f * 0.022, 0.10, (i % 3) * 0.022 - 0.02];
        const tip = [f * 0.032 + 0.012, 0.23 + 0.055 * Math.sin(i * 4.04), rootPoint[2] + 0.018];
        const mid = [lerp(rootPoint[0], tip[0], 0.60), lerp(rootPoint[1], tip[1], 0.58), lerp(rootPoint[2], tip[2], 0.45)];
        tube(basket, stem, [rootPoint, mid, tip], 0.0028, 7);
        for (const sign of [-1, 1]) {
          band(basket, leaf, [mid, [mid[0] + sign * 0.023, mid[1] + 0.023, mid[2] + 0.009],
            [mid[0] + sign * 0.044, mid[1] + 0.027, mid[2] + 0.012]], [0.001, 0.019, 0.001], [0.3, 0, 1], 6);
        }
      }
      return basket;
    }

    function travelerPack(root, mat, female) {
      const satchel = group(root, [female ? -0.292 : -0.301, 0.893, 0.128]);
      satchel.name = '山门纪实 · 侧携藤匣';
      satchel.rotation.z = -0.17;
      loft(satchel, rattanDark, [[-0.137, 0.049, 0.044, 0.044], [-0.118, 0.087, 0.059, 0.063],
        [-0.066, 0.100, 0.069, 0.071], [0.016, 0.097, 0.070, 0.073], [0.070, 0.084, 0.059, 0.063]], { sides: 26, flutes: 0.055 });
      for (let i = 0; i < 9; i += 1) {
        const y = -0.115 + i * 0.022;
        const bulge = Math.sin((i + 2) / 13 * PI);
        const loop = Array.from({ length: 14 }, (_, j) => {
          const turn = TAU * j / 14;
          return [(0.073 + 0.027 * bulge) * Math.sin(turn), y + 0.0028 * Math.sin(turn * 7 + i * PI), -(0.054 + 0.017 * bulge) * Math.cos(turn)];
        });
        tube(satchel, i % 3 === 0 ? basketMat : basketHighlight, loop, 0.0025, 20, true, 4);
      }
      for (const sign of [-1, 1]) {
        tube(satchel, leatherThread, [[sign * 0.058, -0.111, -0.044], [sign * 0.069, -0.036, -0.054],
          [sign * 0.059, 0.044, -0.048], [sign * 0.029, 0.090, -0.006]], 0.0032, 12);
      }
      loft(satchel, rain, [[0.057, 0.088, 0.064, 0.068], [0.078, 0.082, 0.056, 0.057], [0.096, 0.050, 0.04, 0.041],
        [0.102, 0.001, 0.001, 0.001]], { sides: 24, flutes: 0.08 });
      band(satchel, mat.collar, [[0.022, 0.082, -0.041], [0.031, 0.062, -0.069], [0.034, 0.021, -0.074]], [0.022, 0.024, 0.015]);
      tube(satchel, wire, [[-0.019, -0.028, -0.074], [0.007, -0.028, -0.077], [0.014, -0.044, -0.076], [-0.014, -0.044, -0.075]], 0.0027, 11, true);
      tube(satchel, welt, [[-0.062, 0.068, 0.004], [-0.054, 0.139, -0.011], [0.004, 0.176, -0.004], [0.059, 0.077, 0.009]], 0.0061, 15);
      return satchel;
    }

    function mantle(root, female) {
      const cape = group(root, [0, 1.38, 0.004]);
      const hem = -0.84 - Number(female) * 0.045;
      const cover = (p, ring, theta) => {
        const gap = Math.cos(theta);
        p[1] += Math.max(0, gap) * (ring < 3 ? 0.24 - ring * 0.060 : 0) + Math.sin(theta * 5) * (ring < 2 ? 0.018 : 0.008);
        return p;
      };
      loft(cape, rain, [[hem, 0.289, 0.145, 0.25], [-0.683, 0.306, 0.157, 0.258], [-0.48, 0.281, 0.169, 0.23],
        [-0.263, 0.254, 0.177, 0.224], [-0.112, 0.255, 0.182, 0.207], [-0.033, 0.237, 0.16, 0.169],
        [0.05, 0.198, 0.13, 0.145], [0.098, 0.083, 0.072, 0.078]],
      { sides: 42, flutes: 0.074, start: 0.81, span: TAU - 1.62, sculpt: cover });
      for (const sign of [-1, 1]) {
        tube(cape, rainEdge, [[sign * 0.207, hem + 0.164, -0.101], [sign * 0.225, -0.558, -0.111],
          [sign * 0.205, -0.38, -0.117], [sign * 0.182, -0.132, -0.122], [sign * 0.167, -0.033, -0.117],
          [sign * 0.132, 0.048, -0.091], [sign * 0.063, 0.095, -0.063]], 0.0061, 23);
      }
      loft(cape, rainEdge, [[-0.118, 0.252, 0.171, 0.185], [-0.090, 0.25, 0.169, 0.182], [-0.021, 0.241, 0.161, 0.165],
        [0.052, 0.193, 0.134, 0.147], [0.09, 0.086, 0.080, 0.090]], { sides: 34, start: 0.53, span: TAU - 1.06, flutes: 0.065 });
      for (const sign of [-1, 1]) {
        sphere(cape, brass, [sign * 0.103, 0.015, -0.119], [0.011, 0.009, 0.0046]);
      }
      tube(cape, wire, [[-0.105, 0.012, -0.123], [-0.061, -0.006, -0.147], [0, -0.017, -0.161], [0.06, -0.006, -0.149], [0.104, 0.012, -0.125]], 0.0021, 14);
      return cape;
    }

    function torso(root, mat, female) {
      const waist = female ? 0.126 : 0.145;
      loft(root, mat.skin, [[1.393, 0.086, 0.083, 0.082], [1.454, 0.058, 0.058, 0.054], [1.502, 0.052, 0.051, 0.061],
        [1.56, 0.054, 0.050, 0.058, 0, -0.001]], { sides: 22 });
      loft(root, mat.tunic, [
        [0.874, female ? 0.181 : 0.168, 0.114, 0.115], [0.940, waist + 0.029, 0.12, 0.11], [1.016, waist, 0.114, 0.108],
        [1.10, waist + 0.010, 0.118, 0.113], [1.175, 0.162, 0.136, 0.122], [1.258, 0.179, female ? 0.15 : 0.116, 0.125],
        [1.336, 0.188, 0.119, 0.122], [1.394, female ? 0.204 : 0.215, 0.105, 0.103], [1.451, 0.129, 0.085, 0.093],
        [1.494, 0.073, 0.074, 0.072]
      ], { sides: 40, flutes: 0.052 });
      const cross = [
        [[0.069, 1.489, -0.066], [0.056, 1.399, -0.102], [-0.003, 1.337, -0.133],
          [-0.054, 1.263, female ? -0.153 : -0.125], [-0.104, 1.157, -0.115], [-0.139, 1.08, -0.093]],
        [[-0.068, 1.493, -0.06], [-0.058, 1.411, -0.102], [-0.026, 1.356, -0.13], [0.035, 1.272, female ? -0.155 : -0.132],
          [0.084, 1.174, -0.126], [0.125, 1.093, -0.097], [0.133, 1.028, -0.093]]
      ];
      for (const path of cross) {
        const fitting = path.map(([x, y, z]) => [x, y, z - 0.005]);
        band(root, mat.tunicDark, fitting, [0.070, 0.084, 0.078, 0.059, 0.041]);
        band(root, mat.collar, fitting.map(([x, y, z]) => [x, y, z - 0.0035]), [0.052, 0.060, 0.054, 0.034, 0.027]);
        tube(root, mat.hem, fitting.map(([x, y, z]) => [x + 0.019, y - 0.003, z - 0.004]), 0.00215, 19);
      }
      const piping = [[-0.069, 1.489, -0.057], [-0.083, 1.49, 0.004], [-0.055, 1.495, 0.054], [0, 1.498, 0.069],
        [0.058, 1.498, 0.052], [0.08, 1.489, -0.004], [0.068, 1.484, -0.061]];
      tube(root, mat.collar, piping, 0.009, 18);
      for (const sign of [-1, 1]) {
        const strap = [[sign * 0.143, 1.142, -0.071], [sign * 0.127, 1.243, female ? -0.121 : -0.098],
          [sign * 0.136, 1.365, -0.079], [sign * 0.132, 1.459, 0.004], [sign * 0.129, 1.421, 0.091],
          [sign * 0.132, 1.357, 0.110], [sign * 0.151, 1.238, 0.111], [sign * 0.162, 1.13, 0.104]];
        band(root, darkLeather, strap, [0.03, 0.032, 0.032, 0.031], [0, 0.37, 1], 22);
        tube(root, leatherThread, strap.map(([x, y, z]) => [x + sign * 0.011, y + 0.0014, z]), 0.0016, 24);
      }
      return waist;
    }

    function blade(parent) {
      const weapon = group(parent);
      const vertices = [];
      const triangles = [];
      const rows = [[-0.95, 0.001, 0.001], [-0.80, 0.034, 0.009], [-0.46, 0.039, 0.010], [-0.10, 0.045, 0.011], [0.46, 0.054, 0.012]];
      for (let i = 0; i < rows.length; i += 1) {
        const [z, width, thk] = rows[i];
        vertices.push(-width, 0, z, 0, thk, z, width, 0, z, 0, -thk, z);
        if (i === rows.length - 1) continue;
        for (let j = 0; j < 4; j += 1) {
          const p = i * 4 + j;
          const q = i * 4 + (j + 1) % 4;
          triangles.push(p, p + 4, q, q, p + 4, q + 4);
        }
      }
      add(weapon, geometry(vertices, triangles), steel);
      for (const sign of [-1, 1]) {
        tube(weapon, steelEdge, rows.map(([z, width]) => [sign * width, 0.0012, z]), 0.0026, 19, false, 4);
      }
      tube(weapon, brass, [[-0.135, -0.007, 0.495], [-0.092, 0.004, 0.47], [-0.044, 0.021, 0.483],
        [0, 0.025, 0.526], [0.047, 0.020, 0.483], [0.091, 0.005, 0.47], [0.135, -0.007, 0.495]], 0.0136, 24, false, 7);
      tube(weapon, swordJade, [[0, 0.0, 0.49], [0, -0.002, 0.627], [0.001, -0.006, 0.752]], 0.020, 16, false, 12);
      for (let i = 0; i < 9; i += 1) {
        const z = 0.520 + i * 0.026;
        tube(weapon, darkLeather, Array.from({ length: 8 }, (_, j) => {
          const a = j * TAU / 8;
          return [0.022 * Math.sin(a), 0.021 * Math.cos(a) - 0.003, z + 0.007 * Math.sin(a)];
        }), 0.0033, 11, true);
      }
      sphere(weapon, brass, [0, -0.004, 0.765], [0.029, 0.021, 0.018], 16, 8);
      return weapon;
    }

    function scabbard(root, mat) {
      const sheath = group(root, [0.195, 1.015, 0.214]);
      sheath.rotation.z = -0.29;
      sheath.rotation.x = 0.060;
      loft(sheath, darkLeather, [[-0.551, 0.025, 0.014, 0.015], [-0.49, 0.034, 0.018, 0.018],
        [-0.22, 0.038, 0.022, 0.018], [0.06, 0.043, 0.025, 0.020], [0.36, 0.044, 0.025, 0.023]], { sides: 16 });
      for (const y of [-0.52, -0.423, 0.18, 0.34]) {
        const width = y < -0.4 ? 0.037 : 0.046;
        loft(sheath, brass, [[y - 0.017, width, 0.026, 0.026], [y + 0.014, width, 0.028, 0.025]], { sides: 16 });
      }
      const hilt = group(sheath, [0, 0.365, 0]);
      tube(hilt, brass, [[-0.075, 0.002, -0.008], [0, 0.015, 0.002], [0.075, 0.002, -0.008]], 0.0128, 16);
      loft(hilt, swordJade, [[0.01, 0.016, 0.017, 0.017], [0.12, 0.017, 0.018, 0.018], [0.23, 0.016, 0.017, 0.017]], { sides: 16 });
      for (let i = 0; i < 7; i += 1) {
        const y = 0.021 + i * 0.028;
        tube(hilt, darkLeather, [[-0.017, y, 0], [0, y + 0.005, 0.017], [0.017, y, 0], [0, y - 0.006, -0.018]], 0.0033, 12, true);
      }
      sphere(hilt, brass, [0, 0.24, 0], [0.024, 0.020, 0.021], 15, 9);
      const tassel = [[0, 0.25, 0.006], [0.044, 0.23, 0.024], [0.058, 0.158, 0.028], [0.071, 0.115, 0.016]];
      band(hilt, mat.sash, tassel, [0.003, 0.012, 0.019, 0.008]);
      return hilt;
    }

    // Bake only static siblings together. Each joint remains an independently animatable transform.
    function batchStaticMeshes(parent) {
      const batches = new Map();
      for (const child of parent.children) {
        if (!child.isMesh) {
          batchStaticMeshes(child);
          continue;
        }
        if (!batches.has(child.material)) batches.set(child.material, []);
        batches.get(child.material).push(child);
      }
      for (const [material, meshes] of batches) {
        if (meshes.length < 2) continue;
        const positions = [];
        const normals = [];
        const uvs = [];
        for (const mesh of meshes) {
          mesh.updateMatrix();
          const unindexed = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrix);
          const resultPosition = unindexed.getAttribute('position');
          const resultNormal = unindexed.getAttribute('normal');
          const resultUV = unindexed.getAttribute('uv');
          for (let i = 0; i < resultPosition.count; i += 1) {
            positions.push(resultPosition.getX(i), resultPosition.getY(i), resultPosition.getZ(i));
            normals.push(resultNormal.getX(i), resultNormal.getY(i), resultNormal.getZ(i));
            uvs.push(resultUV ? resultUV.getX(i) : 0, resultUV ? resultUV.getY(i) : 0);
          }
          unindexed.dispose();
          mesh.geometry.dispose();
          parent.remove(mesh);
        }
        const result = new T.BufferGeometry();
        result.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
        result.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
        result.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
        add(parent, result, material);
      }
    }

    function makeModel(female) {
      const root = group(bodyRoot);
      root.name = female ? '青岚行者 · 女' : '青岚行者 · 男';
      root.scale.setScalar(female ? 0.947 : 1);
      const pose = group(root);
      const mat = materials(female);
      const waist = torso(pose, mat, female);
      const ties = belt(pose, mat, waist);
      const cloth = skirts(pose, mat, female);
      const arms = [-1, 1].map((side) => arm(pose, side, mat, female));
      const legs = [-1, 1].map((side) => leg(pose, side, mat));
      const { head, fall } = makeHead(pose, mat, female);
      const kit = gourd(pose, mat);
      const basket = medicineBasket(pose, mat, female);
      const satchel = travelerPack(pose, mat, female);
      const cape = mantle(pose, female);
      const hilt = scabbard(pose, mat);
      const sword = blade(root);
      sword.position.set(0, -0.03, -0.013);
      sword.visible = cape.visible = satchel.visible = false;
      batchStaticMeshes(root);
      const palette = ['tunic', 'tunicDark', 'light', 'collar', 'hem', 'trouser', 'sash', 'sashLight', 'thread'];
      const original = palette.map((key) => mat[key].color.getHex());
      return { root, pose, mat, ties, cloth, arms, legs, head, fall, kit, basket, satchel, cape, hilt, sword, palette, original, outfit: 'jade' };
    }

    const models = { male: makeModel(false), female: makeModel(true) };
    models.female.root.visible = false;
    const travel = [0x676551, 0x4f5248, 0xaeaa92, 0xafa184, 0x827a62, 0x43443d, 0x8e6649, 0xaa855b, 0xad9b69];
    let elapsed = 0;
    let phase = 0;
    let stride = 0;
    let hurried = 0;

    function rotate(object, x, y, z, blend) {
      object.rotation.x = lerp(object.rotation.x, x, blend);
      object.rotation.y = lerp(object.rotation.y, y, blend);
      object.rotation.z = lerp(object.rotation.z, z, blend);
    }

    function update(state, dt, options = {}) {
      bodyRoot.visible = !options.hideAvatar;
      const gender = options.gender === 'female' ? 'female' : 'male';
      const outfit = options.outfit === 'traveler' ? 'traveler' : 'jade';
      const model = models[gender];
      for (const key of Object.keys(models)) models[key].root.visible = key === gender && state.mode !== 'earth';
      if (model.outfit !== outfit) {
        model.outfit = outfit;
        const base = outfit === 'traveler' ? travel : model.original;
        model.palette.forEach((key, i) => model.mat[key].color.setHex(base[i]));
        model.cape.visible = outfit === 'traveler';
        model.satchel.visible = outfit === 'traveler';
        model.basket.visible = outfit !== 'traveler';
      }

      const airborne = state.mode !== 'ground';
      const swordMode = state.mode === 'sword';
      const jumping = state.mode === 'jump';
      const dodging = state.mode === 'dodge';
      const inVoid = state.mode === 'void';
      const flying = airborne && !jumping && !swordMode && !dodging && !inVoid;
      const gait = state.gait || (state.speed > 0.35 ? 'walk' : 'idle');
      const now = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.075);
      const blend = 1 - Math.exp(-now * 13.5);
      elapsed += now;
      stride = lerp(stride, !airborne && gait !== 'idle' ? 1 : 0, blend);
      hurried = lerp(hurried, !airborne && gait === 'run' ? 1 : 0, blend);
      const speed = state.speed || 0;
      if (stride > 0.02) phase += now * TAU * clamp(speed / (2.55 + hurried * 0.77), 0.65, 3.9);
      const pull = clamp(speed / 98, 0, 1);
      const flutter = options.reducedMotion ? 0 : Math.sin(elapsed * (4.6 + pull * 3.5)) * (0.022 + pull * 0.032);
      const hover = options.reducedMotion ? 0 : Math.sin(elapsed * 2.7);
      const stepping = Math.sin(phase);
      const bodyYaw = Number.isFinite(state.yaw) ? -state.yaw : 0;

      bodyRoot.position.set(state.x, Math.max(0, state.y) + (options.groundOffset || 0), -state.z);
      bodyRoot.rotation.y = bodyYaw;
      model.sword.visible = swordMode;
      model.hilt.visible = !swordMode;
      const rise = stride * (0.008 + Math.abs(Math.sin(phase)) * lerp(0.035, 0.066, hurried));
      model.pose.position.y = lerp(model.pose.position.y, airborne ? (swordMode ? 0.013 : hover * 0.018) : rise, blend);
      const forwardLean = flying ? -0.24 - pull * 0.83 : dodging ? -0.49 : swordMode ? -0.073 : jumping ? -0.10 : -0.045 - hurried * 0.22;
      const airBank = clamp((state.lastStrafe || 0) * (swordMode ? 0.19 : 0.27), -0.4, 0.4);
      rotate(model.pose, forwardLean, swordMode ? 0.09 : stepping * stride * 0.045, airborne ? airBank : stepping * stride * 0.034, blend);
      rotate(model.sword, hover * 0.034, 0.039, airBank, blend);
      const regard = options.reducedMotion ? 0 : Math.sin(elapsed * 1.2) * 0.029;
      rotate(model.head, airborne ? 0.069 + pull * 0.32 : 0.016 - regard,
        -stepping * stride * 0.039, -airBank * 0.36, blend);
      const hairSwing = gender === 'female' ? 0.47 : 1;
      rotate(model.fall, -0.07 - (flying ? pull * 0.50 : hurried * 0.19) * hairSwing + flutter * hairSwing,
        stride * stepping * 0.045, -airBank * 0.22, blend);
      rotate(model.ties, 0.036 + pull * 0.53 + flutter, flutter * 2.1, stepping * stride * 0.05 + airBank * 0.21, blend);
      rotate(model.kit, -0.07 + stepping * stride * 0.22 + pull * 0.30, flutter, -0.15 + stepping * stride * 0.09, blend);
      rotate(model.satchel, -0.02 + stepping * stride * 0.12 + pull * 0.13, flutter, -0.17 + stepping * stride * 0.065, blend);
      rotate(model.cape, -0.037 + flutter * 0.47 + pull * 0.086, 0.006, -airBank * 0.28, blend);

      for (const { panel, sign, face } of model.cloth) {
        const sway = face < 0 ? 0.06 : -0.04;
        const swing = stepping * sign * stride * lerp(0.16, 0.24, hurried);
        rotate(panel, (face < 0 ? Math.min(swing, 0) : Math.max(swing, 0)) + face * (flutter + pull * 0.14) + sway,
          face * flutter * 1.29, sign * (0.032 + flutter * 0.48 + pull * 0.08), blend);
      }

      for (let i = 0; i < 2; i += 1) {
        const side = i ? 1 : -1;
        const { upper, elbow, wrist } = model.arms[i];
        const { hip, knee, ankle } = model.legs[i];
        const cycle = stepping * side;
        const legSwing = cycle * stride * lerp(0.50, 0.88, hurried);
        const groundedArms = -legSwing * lerp(0.78, 0.91, hurried);
        const mount = swordMode ? (i ? -0.245 : 0.25) : 0;
        rotate(upper,
          swordMode ? 0.20 * side : flying ? -0.11 - 0.22 * pull + side * 0.14 : dodging ? 0.49 - 0.54 * side : jumping ? 0.26 + side * 0.27 : groundedArms,
          swordMode ? side * -0.27 : side * -0.06,
          side * (swordMode ? 0.49 : flying ? 0.17 + 0.09 * pull : dodging ? 0.29 : 0.09 + hurried * 0.07), blend);
        rotate(elbow, swordMode ? 0.40 : flying ? 0.40 + 0.24 * pull : 0.19 + hurried * 0.53 + Math.max(0, groundedArms) * 0.43,
          swordMode ? side * 0.09 : 0, 0, blend);
        rotate(wrist, swordMode ? -0.12 : 0.05, 0, side * 0.07, blend);
        rotate(hip, swordMode ? mount : flying ? -0.49 + side * 0.10 : dodging ? legSwing - 0.4 * side : jumping ? 0.29 - 0.36 * side : inVoid ? 0.08 * side : legSwing,
          swordMode ? side * 0.16 : side * 0.037, side * (swordMode ? 0.075 : 0.018), blend);
        rotate(knee, swordMode ? -0.32 + mount * 0.48 : flying ? -0.13 + side * -0.07 : jumping ? -0.48 : dodging ? -0.45 :
          -stride * (Math.max(0, -cycle) * lerp(0.69, 1.34, hurried) + 0.065), 0, 0, blend);
        rotate(ankle, swordMode ? 0.30 - mount * 0.68 : flying ? -0.28 : jumping ? 0.38 : -legSwing * 0.25,
          swordMode ? side * 0.10 : side * 0.045, 0, blend);
      }
    }

    return { update };
  }

  window.WuJadeHero = { create };
})();
