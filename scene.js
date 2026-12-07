(function () {
  'use strict';

  const TAU = 2 * Math.PI;
  const NEAR = 0.45;
  const WORLD_OVERSCAN = 6;
  const FRAME_PIXEL_BUDGET = 1440000;
  const MAX_FRAME_SIDE = 4096;
  const FAST_FLIGHT_REFERENCE = 4000;
  const DISTANT_BEACON_RANGE = 2550;
  const CHUNK_SIZE = 560;
  const CLOUD_VIEW_RANGE = 1450;
  const SKY_BASE = 1050;
  const SKY_STRATUM = 480;
  const SUN_AZIMUTH = 0.36;
  const SUN_ELEVATION = 0.19;
  const SUN_VECTOR = [Math.cos(SUN_ELEVATION) * Math.sin(SUN_AZIMUTH), Math.sin(SUN_ELEVATION),
    Math.cos(SUN_ELEVATION) * Math.cos(SUN_AZIMUTH)];
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const mix = (a, b, t) => a + (b - a) * t;
  const fade = (value, from, to) => {
    const t = clamp((value - from) / (to - from), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const meshRadius = { pavilion: 9, tower: 13, bridge: 12, portal: 8 };
  const screenShelter = { pavilion: 3.4, tower: 5.2, bridge: 4.5, pine: 0.58, bamboo: 1.7, rock: 0.75 };

  function randomFromSeed(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      return (seed >>> 0) / 4294967296;
    };
  }

  const paperPalette = {
    sky: ['#74979a', '#b7c7b8', '#dddbc1', '#efdfb4'],
    ridges: ['#a4b8af', '#829f9b', '#628981', '#456e66', '#385b4e'],
    ground: ['#a4b09a', '#668674', '#314c3f'],
    river: '#789e94', bank: '#9cad92', trail: '#a5a184', trailEdge: '#75866d',
    rock: ['#5e7667', '#748775', '#4c6053'], wood: '#563d2d',
    roof: ['#354d49', '#546762', '#293f3b'], paper: '#eee2bf'
  };

  function ridgeProfile(random, index) {
    const hills = Array.from({ length: 9 }, (_, i) => ({
      at: (i + random() * 0.72) / 9,
      width: 0.065 + random() * 0.09,
      height: 0.04 + index * 0.012 + random() * 0.135
    }));
    const samples = 170;
    const raw = Array.from({ length: samples }, (_, i) => {
      const t = i / samples;
      const shape = hills.reduce((best, hill) => {
        const gap = Math.abs(t - hill.at);
        const distance = Math.min(gap, 1 - gap) / hill.width;
        return Math.max(best, hill.height * Math.exp(-Math.pow(distance * 2, 1.2)));
      }, 0);
      return shape * (0.88 + random() * 0.2) + random() * 0.005;
    });
    return raw.map((height, i) => (raw[(i + samples - 1) % samples] + height * 2 + raw[(i + 1) % samples]) * 0.25);
  }

  function buildOutlandChunk(column, row, bounds) {
    const random = randomFromSeed(Math.imul(column, 374761393) ^ Math.imul(row, 668265263) ^ 6137);
    const originX = column * CHUNK_SIZE;
    const originZ = row * CHUNK_SIZE;
    const terraces = [];
    const anchors = [];
    const fieldColors = ['#819875', '#8c9c78', '#718c70', '#94a182', '#788d73'];
    const stripColors = ['#a0ab87', '#9ba37b', '#82997a', '#a8ad8b', '#879e7d'];

    for (let z = originZ; z < originZ + CHUNK_SIZE; z += 140) {
      for (let x = originX; x < originX + CHUNK_SIZE; x += 140) {
        const atX = x + 21 + random() * 98;
        const atZ = z + 21 + random() * 98;
        if (Math.abs(atX) < 75) continue;
        const breadth = 25 + random() * 51;
        const length = 36 + random() * 44;
        const rotation = (random() - 0.5) * 1.46;
        const cos = Math.cos(rotation);
        const sin = Math.sin(rotation);
        const point = (u, v) => [atX + u * breadth * cos - v * length * sin, 0.006, atZ + u * breadth * sin + v * length * cos];
        const shade = Math.floor(random() * fieldColors.length);
        terraces.push({
          x: atX, z: atZ, radius: Math.hypot(breadth, length), color: fieldColors[shade], stripColor: stripColors[shade],
          field: [point(-1, -0.63), point(-0.51, -0.98), point(0.55, -1), point(0.94, -0.46), point(1, 0.5), point(0.45, 0.98), point(-0.75, 0.82)],
          strips: [
            [point(-0.9, -0.34), point(0.95, -0.23), point(0.97, -0.12), point(-0.88, -0.2)],
            [point(-0.83, 0.13), point(0.97, 0.25), point(0.99, 0.37), point(-0.82, 0.27)],
            [point(-0.79, 0.51), point(0.81, 0.68), point(0.68, 0.78), point(-0.77, 0.64)],
          ],
        });
        if (Math.abs(atX) > 145 && random() < 0.57) {
          const angle = random() * TAU;
          anchors.push({ kind: 'pine', x: atX - 14, z: atZ + 13, size: 8 + random() * 12, angle });
          if (random() < 0.65) anchors.push({ kind: 'pine', x: atX + 2, z: atZ + 26, size: 7 + random() * 11, angle: angle + 2.2 });
        }
      }
    }

    for (let z = originZ; z < originZ + CHUNK_SIZE; z += 280) {
      for (let x = originX; x < originX + CHUNK_SIZE; x += 280) {
        for (const level of [154, 695]) {
          anchors.push({
            kind: 'cloud-bank', x: x + 16 + random() * 248, z: z + 16 + random() * 248,
            elevation: level + (random() - 0.49) * (level > 200 ? 232 : 164), size: 29 + random() * 53, angle: random() * TAU,
          });
        }
        const atX = x + 38 + random() * 196;
        const atZ = z + 38 + random() * 196;
        const size = 28 + random() * 47;
        if (atX > bounds.minX - size && atX < bounds.maxX + size &&
            atZ > bounds.minZ - size && atZ < bounds.maxZ + size) continue;
        const elevation = 60 + random() * 260;
        const angle = random() * TAU;
        const foot = [];
        const shoulder = [];
        for (let i = 0; i < 5; i += 1) {
          const direction = angle + i * TAU / 5;
          const reach = size * (0.7 + random() * 0.3);
          const dx = Math.cos(direction) * reach;
          const dz = Math.sin(direction) * reach;
          foot.push([atX + dx, 0, atZ + dz]);
          shoulder.push([atX + dx * 0.54, elevation * (0.48 + random() * 0.36), atZ + dz * 0.55]);
        }
        anchors.push({
          kind: 'crag', x: atX, z: atZ, size, elevation, foot, shoulder,
          tip: [atX + Math.cos(angle) * size * 0.14, elevation, atZ + Math.sin(angle) * size * 0.15],
        });
      }
    }

    const roadsideX = originX + 110 + random() * 320;
    const roadsideZ = originZ + 110 + random() * 320;
    if (Math.abs(roadsideX) > 220) {
      anchors.push({ kind: 'stele', x: roadsideX, z: roadsideZ, size: 3.2 + random() * 3.1 });
      if (random() < 0.22) anchors.push({ kind: 'pavilion', x: roadsideX + 22, z: roadsideZ + 31, size: 2.1 + random() * 1.6 });
    } else if (roadsideZ < -200 || roadsideZ > 4650) {
      anchors.push({ kind: 'stele', x: 6, z: roadsideZ, size: 2.8 });
      anchors.push({ kind: 'pine', x: -11, z: roadsideZ + 22, size: 9.3, angle: random() * TAU });
    }
    return { terraces, anchors };
  }

  function createOutlands(bounds, authored) {
    const chunks = new Map();
    let center;
    let neighborhood;
    return (x, z) => {
      const column = Math.floor(x / CHUNK_SIZE);
      const row = Math.floor(z / CHUNK_SIZE);
      const key = `${column},${row}`;
      if (center === key) return neighborhood;
      center = key;
      const terraces = [];
      const props = authored.slice();
      const active = new Set();
      // Three chunks of padding cover the longest render distance, even along a chunk edge.
      for (let r = row - 3; r <= row + 3; r += 1) {
        for (let c = column - 3; c <= column + 3; c += 1) {
          const id = `${c},${r}`;
          let chunk = chunks.get(id);
          if (!chunk) {
            chunk = buildOutlandChunk(c, r, bounds);
            chunks.set(id, chunk);
          }
          active.add(id);
          terraces.push(...chunk.terraces);
          props.push(...chunk.anchors);
        }
      }
      for (const id of chunks.keys()) {
        if (chunks.size <= 77) break;
        if (!active.has(id)) chunks.delete(id);
      }
      neighborhood = { terraces, props: props.sort((a, b) => a.z - b.z) };
      return neighborhood;
    };
  }

  function createUpperClouds() {
    let neighborhoodKey;
    let clouds;
    return (x, y, z) => {
      const column = Math.floor(x / CHUNK_SIZE);
      const row = Math.floor(z / CHUNK_SIZE);
      const band = Math.floor((y - SKY_BASE) / SKY_STRATUM);
      const key = `${column},${row},${band}`;
      if (key === neighborhoodKey) return clouds;
      neighborhoodKey = key;
      clouds = [];
      // A band can leave this neighborhood only once it is already beyond its fade distance.
      for (let altitudeOffset = -4; altitudeOffset <= 4; altitudeOffset += 1) {
        const stratum = band + altitudeOffset;
        if (stratum < 0) continue;
        for (let r = row - 3; r <= row + 3; r += 1) {
          for (let c = column - 3; c <= column + 3; c += 1) {
            const seed = Math.imul(c, 805459861) ^ Math.imul(r, 2246822519) ^ Math.imul(stratum, 3266489917);
            const random = randomFromSeed(seed);
            clouds.push({
              kind: 'cloud-bank',
              x: c * CHUNK_SIZE + 30 + random() * (CHUNK_SIZE - 60),
              z: r * CHUNK_SIZE + 30 + random() * (CHUNK_SIZE - 60),
              elevation: SKY_BASE + stratum * SKY_STRATUM + (random() - 0.5) * 210,
              size: 38 + random() * 66,
              angle: random() * TAU,
            });
          }
        }
      }
      return clouds;
    };
  }

  function buildScenery(landmarks) {
    const random = randomFromSeed(2197);
    const props = [];
    const put = (kind, x, z, size = 1, extra = {}) => props.push({ kind, x, z, size, ...extra });
    for (const landmark of landmarks) {
      const distant = Math.hypot(landmark.x, landmark.z) > 5200;
      const marker = { label: landmark.name, beacon: distant };
      switch (landmark.kind) {
        case 'start':
          put('pavilion', 10, 20, 1.45);
          put('pine', 18, 10, 8.8, { angle: 1.1 });
          put('pine', -14, 11, 9.8, { angle: -0.7 });
          put('bamboo', -8, 13, 1.2, { angle: -0.7 });
          put('banner', -4, 17, 1.18);
          put('lantern', 3.9, 12, 0.94);
          put('drift-lantern', 4.7, 20, 0.56, { angle: 0.4 });
          put('drift-lantern', -2.6, 41, 0.64, { angle: 1.5 });
          put('rock', 9, 9, 2.25, { angle: 1.6 });
          put('pavilion', 36, 44, 1.15);
          break;
        case 'portal':
          put('portal', landmark.x, landmark.z, 1, { label: landmark.name });
          put('banner', landmark.x - 7, landmark.z + 1, 1.35);
          put('banner', landmark.x + 7, landmark.z + 1, 1.35);
          put('drift-lantern', landmark.x - 3.2, landmark.z + 10, 0.65, { angle: 2.3 });
          break;
        case 'bamboo':
          for (let i = 0; i < 6; i += 1) {
            put('bamboo', landmark.x + (i % 3) * 5 - 5, landmark.z + Math.floor(i / 3) * 11, 1 + random(), { angle: random() * TAU });
          }
          put('stele', landmark.x - 12, landmark.z - 6, 1.3, { label: landmark.name });
          break;
        case 'wall':
          put('stele', -49, landmark.z - 10, 1.8, { label: landmark.name });
          break;
        case 'bridge':
          put('bridge', landmark.x, landmark.z, 1.8, { label: landmark.name });
          break;
        case 'gate':
          put('pavilion', landmark.x, landmark.z, distant ? 6.7 : 3.1, marker);
          put('pavilion', landmark.x - 54, landmark.z + 22, 2.25);
          break;
        case 'tower':
          put('tower', landmark.x, landmark.z, distant ? 6.2 : 3.4, marker);
          break;
        case 'peak':
          put('stele', landmark.x, landmark.z, distant ? 17 : 8, marker);
          break;
        default:
          put('stele', landmark.x, landmark.z, 3.5, { label: landmark.name });
      }
    }
    for (let z = -100; z < 4540; z += 25) {
      for (const side of [-1, 1]) {
        const x = side * (8 + random() * 120);
        put(random() < 0.84 ? 'pine' : 'bamboo', x, z + random() * 20, 3 + random() * 10, { angle: random() * TAU });
        put('rock', side * (8 + random() * 75), z + random() * 19, 1.3 + random() * 3, { angle: random() * TAU });
        for (let i = 0; i < 2; i += 1) {
          put('grass', side * (3 + random() * 17), z + random() * 25, 0.45 + random() * 0.9, { angle: random() * TAU });
        }
      }
    }
    for (let z = 38; z < 4540; z += 54) {
      put('stele', 5.6 + Math.sin(z * 0.038) * 1.3, z, 0.6 + random() * 0.55);
    }
    return props.sort((a, b) => a.z - b.z);
  }

  function firstSceneryAt(props, z) {
    let first = 0;
    let end = props.length;
    while (first < end) {
      const mid = Math.floor((first + end) / 2);
      if (props[mid].z < z) first = mid + 1;
      else end = mid;
    }
    return first;
  }

  function create(canvas) {
    const presentation = canvas.getContext('2d', { alpha: false });
    const frameSurface = document.createElement('canvas');
    const ctx = frameSurface.getContext('2d', { alpha: false });
    const { create: createCamera, CROP_Y, FOCUS_Y, HERO_HEIGHT } = window.WuCamera;
    const random = randomFromSeed(417);
    const ridges = paperPalette.ridges.map((_, index) => ridgeProfile(random, index));
    const { BOUNDS: bounds, LANDMARKS: landmarks, OBSTACLES: obstacles } = window.WuMotion;
    const outlands = createOutlands(bounds, buildScenery(landmarks));
    const upperClouds = createUpperClouds();
    const cameraRig = createCamera(bounds, obstacles);
    const paper = document.createElement('canvas');
    paper.width = 128;
    paper.height = 128;
    const paperContext = paper.getContext('2d');
    const grains = paperContext.createImageData(128, 128);
    for (let i = 0; i < grains.data.length; i += 4) {
      grains.data[i] = 20;
      grains.data[i + 1] = 44;
      grains.data[i + 2] = 34;
      grains.data[i + 3] = random() * 27;
    }
    paperContext.putImageData(grains, 0, 0);
    const paperTexture = ctx.createPattern(paper, 'repeat');
    const streamLines = Array.from({ length: 24 }, () => [random() * TAU, random(), random()]);
    const time = { now: 0, stride: 0, stream: 0, lastId: '', serial: 0, arrival: 0, arrivalPoint: null };
    const groundGait = { phase: 0, weight: 0, run: 0, side: 0 };
    const trail = [];
    let camera;
    let clipPlanes;
    let clipX = 0;
    let clipTop = 0;
    let clipBottom = 0;
    let width = 0;
    let height = 0;
    let lastDpr = 0;
    let observedSize = null;
    let viewportDirty = true;
    let skyGradient;
    let vignette;
    let previous = null;
    let cameraRush = 0;
    let appearance = {};
    const viewportObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(([entry]) => {
      observedSize = entry?.contentRect ?? null;
      viewportDirty = true;
    }) : null;
    viewportObserver?.observe(canvas);
    frameSurface.addEventListener?.('contextrestored', () => {
      width = 0;
      viewportDirty = true;
    });

    function prepareFrameSize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.65);
      if (viewportObserver && !viewportDirty && dpr === lastDpr) return;
      const w = Math.max(1, Math.round(observedSize?.width ?? canvas.clientWidth));
      const h = Math.max(1, Math.round(observedSize?.height ?? canvas.clientHeight));
      viewportDirty = false;
      if (w === width && h === height && dpr === lastDpr) return;
      width = w;
      height = h;
      lastDpr = dpr;
      const scale = Math.min(dpr, Math.sqrt(FRAME_PIXEL_BUDGET / (w * h)), MAX_FRAME_SIDE / Math.max(w, h));
      const pixelsWide = Math.max(1, Math.floor(w * scale));
      const pixelsHigh = Math.max(1, Math.floor(h * scale));
      if (frameSurface.width !== pixelsWide) frameSurface.width = pixelsWide;
      if (frameSurface.height !== pixelsHigh) frameSurface.height = pixelsHigh;
      ctx.setTransform(pixelsWide / width, 0, 0, pixelsHigh / height, 0, 0);
      skyGradient = ctx.createLinearGradient(0, 0, 0, height);
      paperPalette.sky.forEach((color, i) => skyGradient.addColorStop(i * 0.21, color));
      const minSide = Math.min(width, height);
      vignette = ctx.createRadialGradient(width * 0.51, height * 0.49, minSide * 0.21,
        width * 0.51, height * 0.52, Math.hypot(width, height) * 0.6);
      vignette.addColorStop(0, '#17292100');
      vignette.addColorStop(0.68, '#1729210b');
      vignette.addColorStop(1, '#17292173');
    }

    function presentFrame() {
      if (ctx.isContextLost?.() || presentation.isContextLost?.()) return;
      if (canvas.width !== frameSurface.width) canvas.width = frameSurface.width;
      if (canvas.height !== frameSurface.height) canvas.height = frameSurface.height;
      presentation.globalCompositeOperation = 'copy';
      presentation.drawImage(frameSurface, 0, 0);
    }

    function cameraVector(dx, dy, dz) {
      const forward = dx * camera.sin + dz * camera.cos;
      return [dx * camera.cos - dz * camera.sin, dy * camera.cp - forward * camera.sp, forward * camera.cp + dy * camera.sp];
    }

    function cameraPoint(x, y, z) {
      return cameraVector(x - camera.x, y - camera.y, z - camera.z);
    }

    function screenPoint(point) {
      return [width * 0.5 + (point[0] * camera.focal) / point[2], height * CROP_Y - (point[1] * camera.focal) / point[2]];
    }

    function project(x, y, z) {
      const point = cameraPoint(x, y, z);
      return point[2] > NEAR ? screenPoint(point) : null;
    }

    function fill(points, color, stroke, weight = 1) {
      if (points.length < 2) return;
      if (points.every(([x]) => x < -WORLD_OVERSCAN) || points.every(([x]) => x > width + WORLD_OVERSCAN) ||
          points.every(([, y]) => y < -WORLD_OVERSCAN) || points.every(([, y]) => y > height + WORLD_OVERSCAN)) return;
      if (stroke && points.some(([x, y]) => x < -WORLD_OVERSCAN || x > width + WORLD_OVERSCAN ||
          y < -WORLD_OVERSCAN || y > height + WORLD_OVERSCAN)) {
        const planes = [[1, 0, 0, WORLD_OVERSCAN], [-1, 0, 0, width + WORLD_OVERSCAN],
          [0, 1, 0, WORLD_OVERSCAN], [0, -1, 0, height + WORLD_OVERSCAN]];
        let outline = points.map(([x, y]) => [x, y, 0]);
        for (const plane of planes) {
          outline = clipToPlane(outline, plane);
          if (outline.length < 3) return;
        }
        points = outline;
      }
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = weight;
        ctx.stroke();
      }
    }

    function clipToPlane(points, [nx, ny, nz, offset]) {
      const distances = points.map(([x, y, z]) => nx * x + ny * y + nz * z + offset);
      if (distances.every((distance) => distance >= 0)) return points;
      const clipped = [];
      let prior = points.length - 1;
      for (let i = 0; i < points.length; i += 1) {
        const a = distances[prior];
        const b = distances[i];
        if ((a >= 0) !== (b >= 0)) {
          const t = a / (a - b);
          const before = points[prior];
          const after = points[i];
          clipped.push([mix(before[0], after[0], t), mix(before[1], after[1], t), mix(before[2], after[2], t)]);
        }
        if (b >= 0) clipped.push(points[i]);
        prior = i;
      }
      return clipped;
    }

    function worldPoly(points, color, stroke, weight) {
      let clipped = points.map((point) => cameraPoint(...point));
      let outside = 0;
      let rejected = 31;
      for (const [x, y, z] of clipped) {
        const code = (z < NEAR ? 1 : 0) | (x < -clipX * z ? 2 : 0) | (x > clipX * z ? 4 : 0) |
          (y > clipTop * z ? 8 : 0) | (y < -clipBottom * z ? 16 : 0);
        outside |= code;
        rejected &= code;
      }
      if (rejected) return;
      for (let i = 0; i < clipPlanes.length; i += 1) {
        if (!(outside & (1 << i))) continue;
        clipped = clipToPlane(clipped, clipPlanes[i]);
        if (clipped.length < 3) return;
      }
      fill(clipped.map(screenPoint), color, stroke, weight);
    }

    function clipStrokeSegment(a, b, padding) {
      let first = 0;
      let last = 1;
      for (let axis = 0; axis < 2; axis += 1) {
        const near = -padding;
        const far = (axis === 0 ? width : height) + padding;
        const delta = b[axis] - a[axis];
        if (!delta) {
          if (a[axis] < near || a[axis] > far) return null;
          continue;
        }
        const entry = (near - a[axis]) / delta;
        const exit = (far - a[axis]) / delta;
        first = Math.max(first, Math.min(entry, exit));
        last = Math.min(last, Math.max(entry, exit));
        if (first > last) return null;
      }
      return [mix(a[0], b[0], first), mix(a[1], b[1], first), mix(a[0], b[0], last), mix(a[1], b[1], last)];
    }

    function stroke(points, color, weight = 1) {
      if (points.length < 2) return;
      const pad = Math.max(WORLD_OVERSCAN, weight * 0.5 + 2);
      ctx.beginPath();
      if (points.every(([x, y]) => x >= -pad && x <= width + pad && y >= -pad && y <= height + pad)) {
        ctx.moveTo(points[0][0], points[0][1]);
        for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
      } else {
        let prior = null;
        let visible = false;
        for (let i = 1; i < points.length; i += 1) {
          const line = clipStrokeSegment(points[i - 1], points[i], pad);
          if (line) {
            const [x0, y0, x1, y1] = line;
            if (!prior || prior[0] !== x0 || prior[1] !== y0) ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            visible = true;
            prior = [x1, y1];
          } else {
            prior = null;
          }
        }
        if (!visible) return;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.stroke();
    }

    function ellipse(x, y, rx, ry, color) {
      if (rx <= 0 || ry <= 0 || x + rx < 0 || x - rx > width || y + ry < 0 || y - ry > height) return;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
      ctx.fillStyle = color;
      ctx.fill();
    }

    function paintSun() {
      // A celestial ray is rotated into view with the camera. World translation never enters its projection.
      const ray = cameraVector(...SUN_VECTOR);
      if (ray[2] < 0.08) return;
      const [sunX, sunY] = screenPoint(ray);
      const sunR = camera.focal * 0.033 / ray[2];
      const outer = sunR * 2.9;
      if (sunX + outer < 0 || sunX - outer > width || sunY + outer < 0 || sunY - outer > height) return;
      const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, outer);
      glow.addColorStop(0, '#f9e8b8c7');
      glow.addColorStop(1, '#f9e8b800');
      ellipse(sunX, sunY, outer, outer, glow);
      ellipse(sunX, sunY, sunR, sunR, '#f5e6bd');
    }

    function landscape(reducedMotion) {
      const horizon = clamp(height * CROP_Y + Math.tan(camera.pitch) * camera.focal, -height, height * 1.6);
      ctx.fillStyle = skyGradient;
      ctx.fillRect(0, 0, width, height);
      paintSun();

      const ground = ctx.createLinearGradient(0, clamp(horizon + 14, 0, height - 1), 0, height);
      paperPalette.ground.forEach((color, i) => ground.addColorStop(i * 0.5, color));
      ctx.fillStyle = ground;
      ctx.fillRect(0, Math.max(0, horizon - 1), width, height);
      const rays = Array.from({ length: 97 }, (_, index) => {
        const x = ((index - 1) / 94) * width;
        const heading = camera.yaw + Math.atan2(x - width * 0.5, camera.focal * camera.cp);
        return { x, turn: heading / TAU, baseline: camera.x * Math.cos(heading) - camera.z * Math.sin(heading) };
      });
      ridges.forEach((profile, index) => {
        const base = horizon + height * (0.012 + index * 0.007);
        const ridge = rays.map(({ x, turn, baseline }) => {
          const phase = turn + baseline / (41000 - index * 4600) + index * 0.318;
          const sample = (phase - Math.floor(phase)) * profile.length;
          const lower = Math.floor(sample);
          const h = mix(profile[lower % profile.length], profile[(lower + 1) % profile.length], sample - lower);
          return [x, base - h * height * (1.42 + index * 0.076)];
        });
        const tone = ctx.createLinearGradient(0, base - height * 0.38, 0, base + height * 0.055);
        tone.addColorStop(0, paperPalette.ridges[index]);
        tone.addColorStop(0.75, paperPalette.ridges[index]);
        tone.addColorStop(1, index < 3 ? '#b5c3af' : '#9cad96');
        fill([...ridge, [width + 4, base + height * 0.055], [-4, base + height * 0.055]], tone);
        if (index < 2) return;
        for (let j = 3; j < ridge.length; j += 7) {
          const mark = ridge[j];
          const slope = ridge[j + 3] || mark;
          const strength = fade(base - mark[1], height * 0.085, height * 0.125) * fade(slope[1] - mark[1], 0, height * 0.018);
          if (strength === 0) continue;
          const fold = Math.min(height * 0.12, (base - mark[1]) * 0.65);
          ctx.globalAlpha = strength;
          fill([mark, slope, [slope[0] + 8, slope[1] + fold], [mark[0] + 4, mark[1] + fold * 0.65]], '#203d3225');
        }
        ctx.globalAlpha = 1;
      });

      const mistTop = horizon - height * 0.032;
      const mist = ctx.createLinearGradient(0, mistTop, 0, mistTop + height * 0.13);
      mist.addColorStop(0, '#e2dfbf00');
      mist.addColorStop(0.36, '#e2dfbf59');
      mist.addColorStop(1, '#e2dfbf00');
      ctx.fillStyle = mist;
      ctx.fillRect(0, mistTop, width, height * 0.13);
      const birdTime = reducedMotion ? 0 : time.now;
      const birdX = width * 0.54 + Math.sin(birdTime * 0.17 - camera.yaw) * width * 0.14;
      const birdY = horizon - height * 0.28;
      for (let i = 0; i < 5; i += 1) {
        const x = birdX + i * 16;
        const y = birdY + i * 6 % 17;
        const wing = 3 + 2 * Math.sin(birdTime * 4 + i);
        stroke([[x - 5, y - wing], [x, y], [x + 5, y - wing]], '#324e4799', 0.8);
      }
    }

    function intersectsView(point, radius) {
      const reach = point[2] + radius;
      return reach > NEAR && Math.abs(point[0]) < reach * width / (2 * camera.focal) + radius &&
        point[1] + radius > -reach * height * (1 - CROP_Y) / camera.focal &&
        point[1] - radius < reach * height * CROP_Y / camera.focal;
    }

    function foregroundOpacity(point, radius, focusDepth) {
      const front = 1 - fade(point[2] - radius, focusDepth * 0.56, focusDepth + 0.18);
      const overlap = 1 - fade(Math.hypot(point[0], point[1]), radius * 0.38, radius + 0.65);
      return 1 - front * overlap * 0.78;
    }

    function paintTerraces(terraces, altitude) {
      const drawDistance = mix(1040, 1460, fade(altitude, 220, 590));
      for (const terrace of terraces) {
        if (Math.abs(terrace.z - camera.z) >= drawDistance || Math.abs(terrace.x - camera.x) >= drawDistance) continue;
        const range = Math.hypot(terrace.z - camera.z, terrace.x - camera.x);
        if (range >= drawDistance) continue;
        const point = cameraPoint(terrace.x, 0, terrace.z);
        if (!intersectsView(point, terrace.radius)) continue;
        const opacity = 0.72 * (1 - fade(range, drawDistance - 190, drawDistance));
        ctx.globalAlpha = opacity;
        worldPoly(terrace.field, terrace.color);
        if (range < 630) {
          ctx.globalAlpha = opacity * (1 - fade(range, 450, 630));
          for (const strip of terrace.strips) worldPoly(strip, terrace.stripColor);
        }
      }
      ctx.globalAlpha = 1;
    }

    function paintGround(z) {
      if (Math.abs(camera.x) > 1540) return;
      const first = Math.max(bounds.minZ - 32, Math.floor((z - 1520) / 16) * 16);
      const last = Math.min(bounds.maxZ + 48, z + 1520);
      for (let pos = last - last % 16; pos >= first; pos -= 16) {
        const point = cameraPoint(-22, 0, pos + 8);
        if (!intersectsView(point, 33)) continue;
        const range = Math.hypot(camera.x, camera.z - pos - 8);
        if (range >= 1520) continue;
        ctx.globalAlpha = 1 - fade(range, 1270, 1520);
        const next = pos + 16;
        const routeX = Math.sin(pos * 0.039) * 1.05;
        const aheadX = Math.sin(next * 0.039) * 1.05;
        worldPoly([[routeX - 3.25, 0.01, pos], [routeX + 3.25, 0.01, pos], [aheadX + 3.25, 0.01, next], [aheadX - 3.25, 0.01, next]], paperPalette.trailEdge);
        worldPoly([[routeX - 2.6, 0.018, pos], [routeX + 2.65, 0.018, pos], [aheadX + 2.45, 0.018, next], [aheadX - 2.45, 0.018, next]], pos % 32 === 0 ? '#9b9a7d' : '#a5a185');
        const drift = Math.sin(pos * 0.015) * 6;
        const nextDrift = Math.sin(next * 0.015) * 6;
        const riverX = -39 + drift;
        const aheadRiver = -39 + nextDrift;
        worldPoly([[riverX - 6, 0.012, pos], [riverX + 6.5, 0.012, pos], [aheadRiver + 6, 0.012, next], [aheadRiver - 6.5, 0.012, next]], paperPalette.bank);
        worldPoly([[riverX - 4.7, 0.023, pos], [riverX + 4, 0.023, pos], [aheadRiver + 4.8, 0.023, next], [aheadRiver - 4.1, 0.023, next]], pos % 48 === 0 ? '#86a79b' : paperPalette.river);
        if (Math.abs(pos - z) < 300) {
          for (let i = 0; i < 3; i += 1) {
            const x = mix(routeX, aheadX, i / 3) + Math.sin(pos + i * 3) * 0.62;
            const p = pos + i * (16 / 3) + 2.2;
            worldPoly([[x - 1.18, 0.035, p], [x + 1.02, 0.035, p + 0.13], [x + 0.82, 0.035, p + 1.62], [x - 1.03, 0.035, p + 1.5]], i % 2 ? '#a8a692' : '#b7b29a');
          }
          const ripple = (time.now * 1.6 + pos * 0.7) % 7;
          const tx = riverX + ripple - 3.7;
          worldPoly([[tx, 0.041, pos + 4], [tx + 1.1, 0.041, pos + 4], [tx + 1.6, 0.041, pos + 4.3], [tx, 0.041, pos + 4.15]], '#dbe2c5b0');
        }
      }
      ctx.globalAlpha = 1;
    }

    function localShadow(x, z, radius) {
      const base = project(x, 0.044, z);
      if (!base) return;
      const depth = cameraPoint(x, 0, z)[2];
      const size = clamp((radius * camera.focal) / depth, 1, 190);
      ellipse(base[0], base[1], size, size * 0.22, '#2a46345d');
    }

    function tree(point, scale, prop) {
      const [x, y] = point;
      const s = scale * prop.size;
      const bend = Math.sin(prop.angle);
      const a = (dx, dy) => [x + (dx + bend * dy * 0.21) * s, y - dy * s];
      fill([a(-0.035, 0), a(0.065, 0), a(0.035, 0.76), a(-0.012, 0.92), a(-0.025, 0.6)], '#4d4b38');
      const colors = ['#3c5d45', '#496c50', '#5d7955', '#637f5c'];
      for (let i = 0; i < 4; i += 1) {
        const top = 0.37 + i * 0.18;
        const reach = (0.47 - i * 0.073) * (0.96 + 0.26 * Math.sin(prop.angle + i));
        const right = i % 2 ? 1.12 : 0.82;
        const left = i % 2 ? 0.78 : 1.24;
        stroke([a(-reach * left * 0.86, top - 0.025), a(0.01, top + 0.09), a(reach * right * 0.78, top + 0.014)], '#3d4a36', Math.max(0.65, s * 0.021));
        fill([a(-reach * left, top), a(-reach * 0.87, top + 0.09), a(-reach * 0.51, top + 0.12), a(-reach * 0.32, top + 0.19), a(reach * 0.12, top + 0.17), a(reach * 0.39, top + 0.12), a(reach * right, top + 0.04), a(reach * 0.69, top - 0.045), a(-reach * 0.62, top - 0.054)], colors[i]);
        stroke([a(-reach * 0.72, top + 0.041), a(-reach * 0.28, top + 0.11), a(reach * 0.23, top + 0.106)], '#a5a98246', Math.max(0.6, s * 0.016));
      }
    }

    function bamboo(point, scale, prop) {
      const [x, y] = point;
      const index = prop.angle || 0.36;
      for (let i = 0; i < 6; i += 1) {
        const q = (i - 2.5) * 0.7 * scale;
        const tall = (5.2 + Math.sin(i * 1.9 + index) * 1.75) * scale * Math.min(prop.size, 2.25);
        const bend = (i - 2.4) * tall * 0.055;
        stroke([[x + q, y], [x + q + bend * 0.3, y - tall * 0.48], [x + q + bend, y - tall]], i % 2 ? '#617953' : '#3f654e', Math.max(0.55, tall * 0.018));
        for (let j = 2; j <= 4; j += 1) {
          const dx = x + q + bend * (j / 4);
          const dy = y - tall * (j / 4);
          const reach = tall * 0.15 * (j % 2 ? -1 : 1);
          fill([[dx, dy + tall * 0.05], [dx + reach, dy - tall * 0.04], [dx + reach * 0.65, dy + tall * 0.027]], '#456c4f');
          fill([[dx, dy], [dx - reach * 0.54, dy - tall * 0.075], [dx - reach * 0.45, dy - tall * 0.019]], '#70865b');
        }
      }
    }

    function wall(wall) {
      const front = wall.z - wall.halfZ;
      const back = wall.z + wall.halfZ;
      // Raised slabs share the collision footprint but leave visible strata and a pass on either side.
      for (let i = 0; i < 10; i += 1) {
        const left = wall.x - wall.halfX + i * wall.halfX / 5;
        const right = left + wall.halfX / 5;
        const h = wall.height;
        const notch = 0.12 * Math.sin(i * 2.86);
        const frontFace = [[left, 0, front], [right, 0, front], [right, h * (0.91 + notch), front], [right - 2.15, h, front], [left + 1.1, h, front], [left, h * 0.83, front]];
        worldPoly([[left, h * 0.83, front], [left + 1.1, h, front], [right - 2.15, h, front], [right, h * (0.91 + notch), front], [right - 0.2, h * 0.92, back], [left + 1.4, h, back]], '#81937d');
        worldPoly([[left, 0, front], [left, 0, back], [left + 1.4, h, back], [left, h * 0.83, front]], '#496455');
        worldPoly([[right, 0, front], [right, 0, back], [right - 0.2, h * 0.92, back], [right, h * (0.91 + notch), front]], '#465e51');
        worldPoly([[left, 0, back], [right, 0, back], [right - 0.2, h * 0.92, back], [left + 1.4, h, back]], '#68826b');
        worldPoly(frontFace, i % 2 ? '#677f6e' : '#5c7867', '#405e5063');
        worldPoly([[left, h * 0.22, front - 0.02], [right, h * 0.36, front - 0.02], [right, h * 0.43, front - 0.02], [left, h * 0.29, front - 0.02]], '#92a08988');
        worldPoly([[left + 0.2, h * 0.58, front - 0.02], [right - 0.9, h * 0.7, front - 0.02], [right, h * 0.64, front - 0.02], [left, h * 0.52, front - 0.02]], '#344e3f54');
      }
    }

    function pavilion(prop, tier = 0) {
      const { x, z, size: s } = prop;
      const xHalf = (tier ? 2.25 : 3.25) * s;
      const zHalf = (tier ? 1.55 : 2.4) * s;
      const lift = tier * 2.85 * s;
      const plate = 0.39 * s + lift;
      const pillarTop = 2.7 * s + lift;
      const eave = 3.0 * s + lift;
      const ridge = 4.25 * s + lift;
      const over = 1.08 * s;
      const pos = (dx, y, dz) => [x + dx, y, z + dz];

      if (!tier) {
        worldPoly([pos(-xHalf - 0.3, 0, -zHalf - 0.3), pos(xHalf + 0.3, 0, -zHalf - 0.3), pos(xHalf + 0.3, plate, -zHalf - 0.3), pos(-xHalf - 0.3, plate, -zHalf - 0.3)], '#65776c');
        worldPoly([pos(-xHalf - 0.35, plate, -zHalf - 0.37), pos(xHalf + 0.35, plate, -zHalf - 0.37), pos(xHalf + 0.35, plate, zHalf + 0.35), pos(-xHalf - 0.35, plate, zHalf + 0.35)], '#9c9f85');
      }
      worldPoly([pos(-xHalf, plate, zHalf), pos(xHalf, plate, zHalf), pos(xHalf, pillarTop, zHalf), pos(-xHalf, pillarTop, zHalf)], '#c6bd95');
      worldPoly([pos(xHalf, plate, -zHalf), pos(xHalf, plate, zHalf), pos(xHalf, pillarTop, zHalf), pos(xHalf, pillarTop, -zHalf)], '#b1ac89');
      for (const dx of [-xHalf, -xHalf * 0.34, xHalf * 0.34, xHalf]) {
        for (const dz of [-zHalf, zHalf]) {
          const top = project(x + dx, pillarTop, z + dz);
          const base = project(x + dx, plate, z + dz);
          if (top && base) stroke([top, base], dz > 0 ? '#554534' : '#644c35', clamp(Math.abs(top[1] - base[1]) * 0.082, 0.65, 35));
        }
      }
      for (const dx of [-xHalf * 0.68, xHalf * 0.68]) {
        const anchor = project(x + dx, pillarTop - 0.48 * s, z - zHalf - 0.24 * s);
        const bottom = project(x + dx, pillarTop - 0.91 * s, z - zHalf - 0.24 * s);
        if (anchor && bottom) {
          const rad = clamp(Math.abs(anchor[1] - bottom[1]) * 0.42, 1, 15);
          ellipse(anchor[0], (anchor[1] + bottom[1]) * 0.5, rad * 1.08, rad * 1.5, '#a94537');
          ellipse(anchor[0] - rad * 0.24, (anchor[1] + bottom[1]) * 0.5, rad * 0.45, rad, '#d7764c');
        }
      }
      const topLeft = pos(-xHalf + 0.28 * s, ridge, 0);
      const topRight = pos(xHalf - 0.28 * s, ridge, 0);
      const nearSide = camera.z < z ? -1 : 1;
      for (const side of [-nearSide, nearSide]) {
        const tail = (zHalf + over) * side;
        const edgeL = pos(-xHalf - over, eave + 0.49 * s, tail);
        const edgeR = pos(xHalf + over, eave + 0.49 * s, tail);
        const lowL = pos(-xHalf, eave, tail * 0.98);
        const lowR = pos(xHalf, eave, tail * 0.98);
        worldPoly([topLeft, topRight, edgeR, lowR, lowL, edgeL], side === -1 ? paperPalette.roof[0] : paperPalette.roof[2], '#293d39', 0.75);
        for (const fraction of [0.36, 0.61, 0.82]) {
          const row = [project(...pos(-xHalf - fraction * over, mix(ridge, eave + 0.32 * s, fraction), tail * fraction)), project(...pos(0, mix(ridge, eave, fraction), tail * fraction)), project(...pos(xHalf + fraction * over, mix(ridge, eave + 0.32 * s, fraction), tail * fraction))];
          if (row.every(Boolean)) stroke(row, '#87918b87', 0.85);
        }
      }
      const spine = [project(...pos(-xHalf - 0.34 * s, ridge + 0.35 * s, 0)), project(...topLeft), project(...topRight), project(...pos(xHalf + 0.34 * s, ridge + 0.36 * s, 0))];
      if (spine.every(Boolean)) stroke(spine, '#314944', clamp(s * 1.2, 1, 6));
    }

    function ring(x, y, z, radius, color, weight, axis = 'flat') {
      const points = [];
      for (let i = 0; i <= 32; i += 1) {
        const phi = (i / 32) * TAU;
        const xOffset = Math.cos(phi) * radius;
        const otherOffset = Math.sin(phi) * radius;
        points.push(axis === 'flat' ? project(x + xOffset, y, z + otherOffset) : project(x + xOffset, y + otherOffset, z));
      }
      if (points.every(Boolean)) {
        stroke(points, color, weight);
        return;
      }
      for (let i = 1; i < points.length; i += 1) {
        if (points[i - 1] && points[i]) stroke([points[i - 1], points[i]], color, weight);
      }
    }

    function altar(prop, point, scale, reducedMotion) {
      const { x, z } = prop;
      const orbit = reducedMotion ? 0 : time.now * 0.42;
      ring(x, 0.04, z, 7.1, '#c6c79d', 1.4);
      ring(x, 0.06, z, 5.55, '#dbc486', 2.1);
      ring(x, 0.08, z, 3.8, '#eee3b1', 1.2);
      const pillar = project(x, 4.8, z);
      if (point && pillar) {
        stroke([point, pillar], '#d5e0ac75', clamp(scale * 0.11, 1, 7));
        ellipse(pillar[0], pillar[1], 2 + Math.min(7, scale * 0.08), 2 + Math.min(7, scale * 0.08), '#e8d7a1');
      }
      for (let i = 0; i < 7; i += 1) {
        const angle = (TAU * i) / 7 + orbit;
        const dx = 4.73 * Math.cos(angle);
        const dz = 4.73 * Math.sin(angle);
        const from = project(x + dx, 0.13, z + dz);
        const to = project(x + dx, 0.8 + Math.sin(angle) * 0.45, z + dz);
        if (from && to) stroke([from, to], '#eedf9ad1', 1.3);
      }
    }

    function bridge(prop) {
      for (let i = -3; i <= 3; i += 1) {
        const x0 = prop.x + i * 2.5;
        const x1 = x0 + 2.5;
        const z = prop.z;
        const y0 = 1.7 - (i - 0.5) * (i - 0.5) * 0.135;
        const y1 = 1.7 - (i + 0.5) * (i + 0.5) * 0.135;
        worldPoly([[x0, y0, z - 2.5], [x1, y1, z - 2.5], [x1, y1, z + 2.5], [x0, y0, z + 2.5]], i % 2 ? '#8d8d74' : '#a2a28a');
        for (const dz of [-2.5, 2.5]) {
          const a = project(x0, y0, z + dz);
          const b = project(x0, y0 + 1.13, z + dz);
          const c = project(x1, y1 + 1.13, z + dz);
          if (a && b && c) stroke([a, b, c], '#5d5e47', 2.2);
        }
      }
    }

    function crag(prop) {
      const rock = ['#536c58', '#6a8168', '#788b72', '#657d67', '#456655'];
      const upperRock = ['#6d826b', '#85977a', '#90a085', '#758e76', '#5c7965'];
      const faces = [];
      function queueFace(color, depth, a, b, c, d) {
        const ux = b[0] - a[0];
        const uy = b[1] - a[1];
        const uz = b[2] - a[2];
        const vx = c[0] - a[0];
        const vy = c[1] - a[1];
        const vz = c[2] - a[2];
        const facing = (uy * vz - uz * vy) * (camera.x - a[0]) + (uz * vx - ux * vz) * (camera.y - a[1]) +
          (ux * vy - uy * vx) * (camera.z - a[2]);
        if (facing < 0) faces.push({ depth, color, vertices: d ? [a, b, c, d] : [a, b, c] });
      }
      for (let i = 0; i < prop.foot.length; i += 1) {
        const next = (i + 1) % prop.foot.length;
        const foot = prop.foot[i];
        const other = prop.foot[next];
        const faceX = (foot[0] + other[0]) * 0.5;
        const faceZ = (foot[2] + other[2]) * 0.5;
        const depth = cameraPoint(faceX, prop.elevation * 0.47, faceZ)[2];
        queueFace(rock[i], depth, foot, other, prop.shoulder[next], prop.shoulder[i]);
        queueFace(upperRock[i], depth - 0.1, prop.shoulder[i], prop.shoulder[next], prop.tip);
      }
      faces.sort((a, b) => b.depth - a.depth);
      for (const face of faces) worldPoly(face.vertices, face.color);
    }

    function cloudBank(point, size, angle) {
      const [x, y] = point;
      const span = Math.min(size, 226);
      const billow = Math.cos(angle) * 0.18;
      const thickness = clamp(span * 0.17, 1.1, 28);
      const tint = ctx.createLinearGradient(x, y - thickness, x, y + thickness * 1.3);
      tint.addColorStop(0, '#edf0d00b');
      tint.addColorStop(0.48, '#f5efdcad');
      tint.addColorStop(1, '#bdd0c11c');
      ellipse(x - span * 0.39, y + thickness * billow, span * 0.73, thickness * 0.66, tint);
      ellipse(x + span * 0.21, y - thickness * 0.31, span * 0.58, thickness, tint);
      ellipse(x + span * 0.72, y + thickness * 0.07, span * 0.44, thickness * 0.57, tint);
      stroke([[x - span * 0.91, y + thickness * 0.46], [x - span * 0.36, y + thickness * 0.52],
        [x + span * 0.42, y + thickness * 0.49], [x + span * 0.94, y + thickness * 0.27]], '#abc1b993', Math.min(2.1, thickness * 0.22));
    }

    function sceneProp(entry, reducedMotion) {
      const { prop, at, scale } = entry;
      const [x, y] = at || [0, 0];
      const s = clamp(scale * prop.size, 0.05, 380);
      switch (prop.kind) {
        case 'crag':
          crag(prop);
          break;
        case 'cloud-bank':
          cloudBank(at, s, prop.angle);
          break;
        case 'pine':
          localShadow(prop.x, prop.z, prop.size * 0.51);
          tree(at, Math.min(scale, height * 0.76 / prop.size), prop);
          break;
        case 'bamboo':
          bamboo(at, Math.min(scale, height * 0.7 / (7 * Math.min(prop.size, 2.25))), prop);
          break;
        case 'rock':
          fill([[x - s * 0.97, y], [x - s * 0.75, y - s * 0.62], [x - s * 0.17, y - s * 0.91], [x + s * 0.56, y - s * 0.53], [x + s * 0.8, y - s * 0.17], [x + s * 0.65, y + s * 0.18]], paperPalette.rock[0]);
          fill([[x - s * 0.75, y - s * 0.62], [x - s * 0.17, y - s * 0.91], [x + s * 0.56, y - s * 0.53], [x - s * 0.24, y - s * 0.42]], paperPalette.rock[1]);
          fill([[x - s * 0.24, y - s * 0.42], [x + s * 0.56, y - s * 0.53], [x + s * 0.8, y - s * 0.17], [x + s * 0.65, y + s * 0.18]], paperPalette.rock[2]);
          break;
        case 'grass':
          for (let i = 0; i < 5; i += 1) {
            const lean = (i - 2) * s * 0.33;
            const tall = (0.54 + 0.37 * Math.abs(Math.sin(i + prop.angle))) * s;
            fill([[x - 0.055 * s, y], [x + lean, y - tall], [x + lean * 0.52 + 0.08 * s, y - tall * 0.38], [x + 0.12 * s, y]], i % 2 ? '#6d8a62' : '#4b7357');
          }
          break;
        case 'banner': {
          const lean = reducedMotion ? 0 : Math.sin(time.now * 2.7 + prop.z) * s * 0.28;
          stroke([[x, y], [x, y - s * 4]], '#58493a', clamp(s * 0.12, 0.65, 13));
          fill([[x + 0.1 * s, y - 3.8 * s], [x + 1.22 * s, y - 3.73 * s + lean], [x + 1.45 * s, y - 3.15 * s + lean], [x + 1.12 * s, y - 2.16 * s], [x + 0.1 * s, y - 2.39 * s]], '#934537', '#d1a268', 0.55);
          stroke([[x + 0.68 * s, y - 3.46 * s], [x + 0.64 * s, y - 2.72 * s]], '#eac68b', clamp(s * 0.075, 0.6, 4));
          break;
        }
        case 'lantern':
          stroke([[x, y], [x, y - s * 2.77], [x - s * 0.57, y - s * 2.77]], '#5a4837', clamp(s * 0.085, 0.5, 8));
          ellipse(x - s * 0.49, y - s * 2.39, s * 0.29, s * 0.37, '#b05a3c');
          ellipse(x - s * 0.53, y - s * 2.39, s * 0.16, s * 0.28, '#df9958');
          break;
        case 'drift-lantern': {
          const swing = reducedMotion ? 0 : s * 0.11 * Math.sin(time.now * 1.3 + prop.angle);
          const flame = ctx.createRadialGradient(x, y, 0, x, y, s * 1.75);
          flame.addColorStop(0, '#f3cf69c4');
          flame.addColorStop(1, '#e7a35100');
          ellipse(x, y, s * 1.75, s * 1.55, flame);
          fill([[x - s * 0.49 + swing, y - s * 0.49], [x + s * 0.37 + swing, y - s * 0.53], [x + s * 0.49, y + s * 0.21], [x + s * 0.23, y + s * 0.44], [x - s * 0.26, y + s * 0.44], [x - s * 0.46, y + s * 0.26]], '#d79055', '#8e5b43', 0.75);
          stroke([[x - s * 0.15 + swing, y - s * 0.44], [x - s * 0.04, y + s * 0.27], [x + s * 0.05, y + s * 0.62]], '#e8bc79', 1);
          break;
        }
        case 'portal':
          altar(prop, at, scale, reducedMotion);
          break;
        case 'pavilion':
          pavilion(prop);
          break;
        case 'tower':
          pavilion(prop);
          pavilion(prop, 1);
          pavilion(prop, 2);
          break;
        case 'bridge':
          bridge(prop);
          break;
        default:
          fill([[x - s * 0.41, y + s * 0.14], [x - s * 0.28, y - s * 1.6], [x + s * 0.27, y - s * 1.79], [x + s * 0.43, y + s * 0.14]], '#738374', '#50695c');
          stroke([[x + s * 0.09, y - s * 1.46], [x + s * 0.085, y - s * 0.32]], '#c8c8a0', clamp(s * 0.11, 0.75, 7));
      }
      const labelLimit = prop.beacon ? 2200 : 118;
      if (!prop.label || entry.range >= labelLimit) return;
      const above = { bridge: 3.3, portal: 5.6, pavilion: 5.2 * prop.size, tower: 10.7 * prop.size }[prop.kind] ?? prop.size * 2.25;
      const flag = project(prop.x, above, prop.z);
      if (!flag || flag[0] < -20 || flag[0] > width + 20 || flag[1] < -20 || flag[1] > height + 20) return;
      const fontSize = clamp(19 - entry.range * (prop.beacon ? 0.004 : 0.09), 10, 16);
      ctx.save();
      ctx.globalAlpha *= 1 - fade(entry.range, labelLimit * 0.75, labelLimit);
      ctx.shadowColor = '#d2dcc2';
      ctx.shadowBlur = 2;
      ctx.fillStyle = '#263e37';
      ctx.font = `600 ${fontSize}px "Noto Serif SC", "Songti SC", SimSun, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(prop.label, flag[0], flag[1]);
      ctx.restore();
    }

    function updateGroundGait(state, dt, viewYaw) {
      const grounded = state.mode === 'ground';
      const blend = -Math.expm1(-dt * 13);
      const weight = grounded && state.gait !== 'idle' ? fade(state.speed, 0.17, 2.4) : 0;
      const running = grounded && (state.gait === 'run' || (!state.gait && state.speed > 8.65));
      const relativeSide = grounded && state.speed > 0.2
        ? clamp((state.vx * Math.cos(viewYaw) - state.vz * Math.sin(viewYaw)) / state.speed, -1, 1) : 0;
      groundGait.weight = mix(groundGait.weight, weight, blend);
      groundGait.run = mix(groundGait.run, running ? weight : 0, blend);
      groundGait.side = mix(groundGait.side, relativeSide, blend);
      if (grounded && state.speed > 0.17) {
        const cycleDistance = mix(3.9, 4.9, groundGait.run);
        groundGait.phase = (groundGait.phase + TAU * state.speed * dt / cycleDistance) % TAU;
      }
    }

    function groundPose(p, reducedMotion) {
      const { weight, run, side } = groundGait;
      const phase = reducedMotion ? mix(0.36, 1.12, run) : groundGait.phase;
      const step = Math.sin(phase);
      const direction = clamp(0.52 + side * 1.04, -0.76, 1);
      const bob = reducedMotion ? 0 : (0.5 - 0.5 * Math.cos(phase * 2)) * weight * mix(0.012, 0.044, run);
      const lean = weight * direction * mix(0.013, 0.246, run);
      const twist = step * weight * mix(0.006, 0.029, run);
      const torso = (dx, dy) => p(dx + lean * (dy - 0.36), dy + bob + dx * twist);

      function leg(sign, sweep) {
        const swing = Math.max(sweep, 0);
        const stride = sweep * weight * mix(0.092, 0.265, run);
        const lift = swing * weight * mix(0.058, 0.204, run);
        const tuck = lift * mix(0.19, 0.64, run);
        const hip = p(sign * 0.085, 0.36 + bob);
        const knee = p(sign * (0.116 + run * 0.013) + direction * stride, 0.18 + lift * 0.73 + bob * 0.4);
        const foot = p(sign * 0.113 + direction * (stride - tuck), 0.008 + lift);
        return [hip, knee, foot];
      }

      function arm(sign, sweep) {
        const pump = -sweep * weight;
        const bent = run * 0.098;
        const elbowX = sign * (0.23 + run * 0.035) + direction * pump * mix(0.028, 0.145, run);
        const wristX = sign * (0.232 + run * 0.017) + direction * pump * mix(0.057, 0.24, run);
        return [torso(sign * 0.132, 0.725), torso(elbowX, 0.585 + pump * bent * 0.42),
          torso(wristX, 0.49 + bent + pump * mix(0.049, 0.162, run))];
      }

      const tail = run * direction * (0.085 + (reducedMotion ? 0 : Math.cos(phase * 2) * 0.025));
      return { torso, tail, leftLeg: leg(-1, step), rightLeg: leg(1, -step), leftArm: arm(-1, step), rightArm: arm(1, -step) };
    }

    function hero(state, reducedMotion, alpha = 1, atPosition = state) {
      const earth = state.mode === 'earth';
      const y0 = earth ? 0.01 : atPosition.y;
      const body = project(atPosition.x, y0, atPosition.z);
      const head = project(atPosition.x, y0 + HERO_HEIGHT, atPosition.z);
      const focusPoint = cameraPoint(atPosition.x, y0 + (earth ? 0 : FOCUS_Y), atPosition.z);
      if (focusPoint[2] <= NEAR) return;
      const focus = screenPoint(focusPoint);
      const uprightSize = camera.focal * HERO_HEIGHT / focusPoint[2];
      const apparentHeight = body && head ? Math.abs(body[1] - head[1]) : uprightSize * camera.cp;
      const poleSize = uprightSize * 0.44 * fade(Math.abs(camera.sp), 0.76, 0.998);
      const s = clamp(Math.max(apparentHeight, poleSize), 5, height * 0.42);
      const x = focus[0];
      const y = focus[1] + (earth ? 0 : s * FOCUS_Y / HERO_HEIGHT);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (earth) {
        localShadow(atPosition.x, atPosition.z, 1.35);
        const offset = reducedMotion ? 0.3 : Math.sin(time.now * 11) * 0.31;
        fill([[x - 0.48 * s, y], [x - 0.24 * s, y - 0.06 * s], [x + offset * s, y - 0.13 * s], [x + 0.33 * s, y - 0.05 * s], [x + 0.53 * s, y]], '#aa8b5e');
        stroke([[x - 0.52 * s, y - s * 0.07], [x - 0.15 * s, y - s * 0.16], [x + 0.39 * s, y - s * 0.12]], '#d1b582a5', clamp(s * 0.035, 1, 7));
        ctx.restore();
        return;
      }
      const loop = reducedMotion ? 0 : time.stride;
      const dodge = state.mode === 'dodge' ? clamp(state.speed / 8, 0, 1) * Math.sin(loop) : 0;
      const air = y0 > 0.3 || state.mode === 'sword';
      const fast = clamp(state.speed / 80, 0, 1);
      const flutter = reducedMotion ? 0 : Math.sin(time.now * 8) * (0.03 + fast * 0.04);
      const p = (dx, dy) => [x + s * dx, y - s * dy];
      const pose = state.mode === 'ground' ? groundPose(p, reducedMotion) : null;
      const torso = pose?.torso || p;
      const viewingAngle = (state.yaw || 0) - camera.yaw;
      const front = fade(-Math.cos(viewingAngle), -0.13, 0.45);
      const profileOffset = Math.sin(viewingAngle) * 0.072;
      const chest = (dx, dy) => torso(dx + profileOffset * fade(dy, 0.29, 0.86), dy);
      const tail = pose?.tail || 0;
      if (alpha === 1) localShadow(atPosition.x, atPosition.z, clamp(1.02 - y0 * 0.016, 0.16, 1.1));

      if (state.mode === 'sword') {
        fill([p(-0.32, 0.006), p(0.20, 0.033), p(0.41, 0.12), p(0.30, 0.005), p(-0.21, -0.095)], '#d7e2b5', '#536d65');
        stroke([p(-0.24, -0.018), p(0.24, 0.04), p(0.4, 0.117)], '#fbefc4', clamp(s * 0.028, 1.3, 3.3));
        stroke([p(-0.32, -0.085), p(-0.24, 0.069)], '#af9161', clamp(s * 0.038, 1, 4));
      }
      const legY = air ? 0.08 : 0;
      const leftLeg = pose?.leftLeg || [p(-0.081, 0.36), p(-0.119 + dodge * 0.04, 0.19),
        p(-0.108 - dodge * 0.055, legY + Math.max(dodge, 0) * 0.09)];
      const rightLeg = pose?.rightLeg || [p(0.085, 0.37), p(0.124 - dodge * 0.054, 0.16),
        p(0.116 + dodge * 0.054, legY + Math.max(-dodge, 0) * 0.09)];
      const legA = leftLeg[2];
      const legB = rightLeg[2];
      stroke(leftLeg, '#302e28', clamp(s * 0.091, 1, 22));
      stroke(rightLeg, '#37362f', clamp(s * 0.088, 1, 22));
      stroke([legA, [legA[0] - s * 0.056, legA[1] + s * 0.016]], '#29312c', clamp(s * 0.053, 1, 11));
      stroke([legB, [legB[0] + s * 0.05, legB[1] + s * 0.02]], '#29312c', clamp(s * 0.06, 1, 11));

      const travel = appearance.outfit === 'traveler';
      const female = appearance.gender === 'female';
      const robe = state.realm === 'void' ? '#7d717a' : state.mode === 'blood' ? '#b34a40' : travel ? '#585748' : '#396e64';
      fill([chest(-0.088, 0.8), chest(-0.166, 0.755), chest(-0.18, 0.58), chest(-0.133, 0.49),
        chest(-0.221 - fast * 0.1 - flutter - tail, 0.234), chest(-0.074 - tail, 0.203), chest(0.008, 0.288),
        chest(0.107 - tail, 0.192), chest(0.227 - fast * 0.11 + flutter - tail, 0.246), chest(0.119, 0.489),
        chest(0.178, 0.63), chest(0.139, 0.765), chest(0.071, 0.805)], robe, '#382e2b', clamp(s * 0.022, 1, 3));
      fill([chest(-0.07, 0.765), chest(0.044, 0.733), chest(0.104, 0.529), chest(0.017, 0.502),
        chest(-0.097, 0.646)], travel ? '#9f8a65' : '#d0c1a3', '#dbbb94', 0.8);
      stroke([chest(-0.142, 0.51), chest(0.12, 0.496)], '#373c35', clamp(s * 0.05, 1, 6));
      const arms = air ? 0.095 + fast * 0.15 : 0.01;
      const right = pose?.rightArm || [p(0.126, 0.726), p(0.227 + arms, 0.593 + arms), p(0.231 + arms, 0.487 + arms)];
      const left = pose?.leftArm || [p(-0.134, 0.725), p(-0.225 - arms, 0.61 + arms), p(-0.23 - arms + dodge * 0.032, 0.50 + arms)];
      stroke(right, robe, clamp(s * 0.089, 1, 14));
      stroke(left, robe, clamp(s * 0.087, 1, 14));
      ellipse(...right[2], s * 0.026, s * 0.033, '#c6a884');
      ellipse(...left[2], s * 0.023, s * 0.031, '#c5a67c');
      if (front < 1) {
        ctx.globalAlpha = alpha * (1 - front);
        stroke([chest(-0.074, 0.377), chest(0.112, 0.709)], '#313832', clamp(s * 0.025, 0.9, 3));
        fill([chest(-0.092, 0.464), chest(-0.155, 0.454), chest(-0.161, 0.336), chest(-0.103, 0.314),
          chest(-0.078, 0.371)], '#b19255', '#634d34');
      }
      if (front > 0) {
        ctx.globalAlpha = alpha * front;
        stroke([chest(-0.061, 0.775), chest(0.045, 0.635), chest(0.083, 0.72)], '#e2ac83', clamp(s * 0.023, 1, 3));
      }
      ctx.globalAlpha = alpha;
      ellipse(...chest(0, 0.855), s * 0.069, s * 0.105, '#cbac86');
      fill([chest(-0.073, 0.91), chest(-0.035, 0.951), chest(0.065, 0.95), chest(0.082, 0.879),
        chest(0.057, mix(0.805, 0.882, front)), chest(-0.058, mix(0.82, 0.89, front))], '#242f2d');
      ellipse(...chest(0.014, 0.967), s * (female ? 0.038 : 0.048), s * 0.035, '#26322e');
      stroke([chest(-0.041, 0.968), chest(0.072, 0.969)], '#ceb079', clamp(s * 0.01, 1, 2));
      if (front > 0) {
        ctx.globalAlpha = alpha * front;
        ellipse(...chest(-0.024, 0.852), s * 0.007, s * 0.005, '#352e2a');
        ellipse(...chest(0.025, 0.851), s * 0.007, s * 0.005, '#352e2a');
      }
      if (front < 1) {
        ctx.globalAlpha = alpha * (1 - front);
        stroke([chest(0.042, 0.853), chest(0.064 - fast * 0.057, 0.749),
          chest(0.011 - fast * 0.09 - flutter, female ? 0.47 : 0.665)], '#283630', clamp(s * 0.032, 1, 6));
      }
      ctx.restore();
    }

    function travelWake(reducedMotion, mode) {
      const points = [];
      let prior;
      for (const [index, sample] of trail.entries()) {
        const point = cameraPoint(sample.x, Math.max(0.08, sample.y) + 0.45 - 0.065 * index, sample.z);
        const visible = point[2] >= NEAR;
        if (prior && visible !== (prior[2] >= NEAR)) {
          const portion = (NEAR - prior[2]) / (point[2] - prior[2]);
          points.push(screenPoint([mix(prior[0], point[0], portion), mix(prior[1], point[1], portion), NEAR]));
          if (!visible) break;
        }
        if (visible) {
          const position = screenPoint(point);
          if (mode === 'thunder') position[0] += (index % 2 ? 1 : -1) * index * 2.9;
          if (mode === 'blood' && !reducedMotion) position[0] += Math.sin(time.now * 20 + index) * index * 3;
          points.push(position);
        }
        prior = point;
      }
      return points;
    }

    function atmosphere(state, reducedMotion, fast) {
      const mode = state.mode;
      const inVoid = state.realm === 'void';
      const center = project(state.x, Math.max(0, state.y) + FOCUS_Y, state.z) || [width * 0.5, height * CROP_Y];
      if (inVoid) {
        ctx.fillStyle = '#30415770';
        ctx.fillRect(0, 0, width, height);
        const radiusX = Math.min(width * 0.42, height * 0.66);
        const radiusY = height * 0.45;
        const mist = ctx.createRadialGradient(width * 0.5, height * 0.52, radiusY * 0.5, width * 0.5, height * 0.52, radiusX + height * 0.26);
        mist.addColorStop(0, '#19203317');
        mist.addColorStop(1, '#141428e8');
        ctx.fillStyle = mist;
        ctx.beginPath();
        ctx.rect(0, 0, width, height);
        ctx.ellipse(width * 0.5, height * 0.49, radiusX, radiusY, 0, 0, TAU);
        ctx.fill('evenodd');
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#b5c8cf9e';
        ctx.beginPath();
        ctx.ellipse(width * 0.5, height * 0.49, radiusX, radiusY, 0, 0, TAU);
        ctx.stroke();
        const spin = reducedMotion ? 0 : time.now * 0.18;
        const relative = (state.z + 13) - ((state.z + 13) % 18);
        for (let i = 0; i < 6; i += 1) {
          const x = Math.sin(spin + i * 2.33) * (6 + i * 2.7) + state.x;
          const z = relative + 9 + 19 * i;
          const baseY = Math.max(1, state.y + Math.cos(i * 3 + spin) * 3.5);
          const star = project(x, baseY, z);
          if (!star) continue;
          const py = clamp(height * 0.1 / (i + 2), 5, 22);
          fill([[star[0], star[1] - py], [star[0] + py * 0.36, star[1]], [star[0], star[1] + py * 0.66], [star[0] - py * 0.36, star[1]]], '#d5d7f04c', '#c1b6e9b8');
          ellipse(star[0], star[1], 2, 2, '#e4d6f3');
        }
        for (let j = 0; j < 7; j += 1) {
          const depth = relative + j * 14;
          const a = project(state.x - 16 - j * 3, Math.max(0.1, state.y - 0.8), depth);
          const b = project(state.x + 16 + j * 3, Math.max(0.1, state.y - 0.8), depth);
          if (a && b) stroke([a, b], '#c5aee643', 1.1);
        }
      }

      if (['blood', 'line', 'thunder'].includes(mode)) {
        const colors = { blood: '#ad3f36a8', line: '#f4f2c9ca', thunder: '#b8e7fcdb' };
        const actual = travelWake(reducedMotion, mode);
        stroke(actual, colors[mode], mode === 'blood' ? 22 : mode === 'line' ? 2.5 : 4.5);
        if (mode === 'blood') stroke(actual, '#df7a5aa6', 3.2);
      }

      if (!reducedMotion && fast > 0.48) {
        const intensity = fade(fast, 0.48, 1.21);
        const isBlood = mode === 'blood';
        const tone = mode === 'thunder' ? '#bae3f5' : isBlood ? '#d88b73' : '#f0e8c6';
        const count = clamp(fast * 5.7 + 4, 6, streamLines.length);
        const extent = Math.hypot(width, height) * 0.61;
        for (let i = 0; i < Math.ceil(count); i += 1) {
          const [angle, delay, strength] = streamLines[i];
          const phase = (time.stream * (0.62 + strength * 0.31) + delay) % 1;
          const from = (0.55 + phase * 0.54) * extent;
          const to = from + extent * strength * 0.14;
          const dx = Math.cos(angle);
          const dy = Math.sin(angle) * 0.72;
          ctx.globalAlpha = intensity * Math.sin(phase * Math.PI) * clamp(fast * 0.105, 0.05, 0.27) * Math.min(1, count - i);
          stroke([[center[0] + from * dx, center[1] + from * dy], [center[0] + to * dx, center[1] + to * dy]], tone, 0.65 + strength * 0.65);
        }
        ctx.globalAlpha = 1;
      }

      if (time.arrival > 0) {
        const t = time.arrival;
        const color = time.lastId === 'portal' ? '#e0ca92' : time.lastId === 'blink' ? '#dce9d2' : '#c1d4e9';
        const radius = reducedMotion ? 2.3 : mix(1.8, 8.4, 1 - t);
        const { x, y, z } = time.arrivalPoint;
        ctx.globalAlpha = t * 0.66;
        ring(x, y + 0.08, z, radius, color, 1.4 + t * 1.7);
        ctx.globalAlpha = 1;
      }
    }

    function render(state, dt, options = {}) {
      if (ctx.isContextLost?.() || presentation.isContextLost?.()) return;
      appearance = options;
      prepareFrameSize();
      ctx.globalAlpha = 1;
      const reducedMotion = Boolean(options.reducedMotion);
      const fast = clamp(Math.log1p(state.speed / 92), 0, 4.1);
      time.now += dt;
      time.stride += dt * mix(8, 13, clamp(state.speed / 8, 0, 1));
      time.stream += dt * (0.35 + fast * 0.82);
      if (state.serial !== time.serial) {
        time.serial = state.serial;
        const id = state.event?.id;
        if (state.event?.kind === 'success' && ['blink', 'portal', 'void'].includes(id)) {
          time.lastId = id;
          time.arrival = 1;
          time.arrivalPoint = { x: state.x, y: Math.max(0, state.y), z: state.z };
        }
      }
      time.arrival = Math.max(0, time.arrival - dt * 2.65);

      const last = previous || state;
      if (state.realm !== last.realm || state.mode !== last.mode || state.transferDistance !== last.transferDistance ||
          Math.hypot(state.x - last.x, state.z - last.z) > Math.max(110, state.speed * dt * 1.8)) trail.length = 0;
      previous = { x: state.x, z: state.z, realm: state.realm, mode: state.mode, transferDistance: state.transferDistance };
      const rushTarget = Math.sqrt(clamp((state.speed - 25) / (FAST_FLIGHT_REFERENCE - 25), 0, 1));
      cameraRush = reducedMotion ? 0 : mix(cameraRush, rushTarget, 1 - Math.exp(-dt * 7));
      camera = cameraRig.update(state, width, height, cameraRush, dt, options);
      updateGroundGait(state, dt, camera.yaw);
      clipX = (width * 0.5 + WORLD_OVERSCAN) / camera.focal;
      clipTop = (height * CROP_Y + WORLD_OVERSCAN) / camera.focal;
      clipBottom = (height * (1 - CROP_Y) + WORLD_OVERSCAN) / camera.focal;
      clipPlanes = [[0, 0, 1, -NEAR], [1, 0, clipX, 0], [-1, 0, clipX, 0], [0, -1, clipTop, 0], [0, 1, clipBottom, 0]];

      const { terraces, props } = outlands(camera.x, camera.z);
      landscape(reducedMotion);
      paintTerraces(terraces, state.y);
      paintGround(state.z);
      const entries = [];
      const cloudPresence = clamp((state.y - 18) / 100, 0, 1);
      const upperPresence = fade(state.y, 750, 1140);
      const actorY = state.mode === 'earth' ? 0.15 : state.y + FOCUS_Y;
      const focusDepth = Math.max(NEAR, cameraPoint(state.x, actorY, state.z)[2]);
      function queueProp(prop, cloudOpacity) {
        const cloud = prop.kind === 'cloud-bank';
        const summit = prop.kind === 'crag';
        const viewRange = prop.beacon ? DISTANT_BEACON_RANGE : cloud ? CLOUD_VIEW_RANGE : summit || prop.label ? 1450 : 830;
        if ((cloud && !cloudOpacity) || Math.abs(prop.z - camera.z) > viewRange + 4 || Math.abs(prop.x - camera.x) > viewRange + 4) return;
        const drift = prop.kind === 'drift-lantern';
        const driftTime = reducedMotion ? prop.angle : time.now * 0.44 + prop.angle;
        const atX = drift ? prop.x + Math.sin(driftTime) * 1.95 : prop.x;
        const atY = drift ? 3.1 + Math.cos(driftTime * 1.32) * 0.85 : cloud ? prop.elevation : summit ? prop.elevation * 0.47 : 0;
        const atZ = drift ? prop.z + Math.sin(driftTime * 0.65) * 2.25 : prop.z;
        const range = Math.hypot(atX - camera.x, atY - camera.y, atZ - camera.z);
        if (range >= viewRange) return;
        const p = cameraPoint(atX, atY, atZ);
        const radius = summit ? Math.max(prop.size, prop.elevation) * 0.72 : (meshRadius[prop.kind] || 0) * prop.size;
        const mesh = radius > 0;
        const depth = p[2];
        if (mesh ? !intersectsView(p, radius) : depth <= (cloud ? 12 : NEAR)) return;
        const at = depth > NEAR ? screenPoint(p) : null;
        const scale = camera.focal / Math.max(depth, NEAR);
        const extent = scale * prop.size;
        const margin = 4 * extent;
        if (!mesh && (at[0] < -margin || at[0] > width + margin || at[1] > height + margin * 1.6 || at[1] < -margin)) return;
        const nearOpacity = cloud ? cloudOpacity * fade(depth, 12, 77) : fade(depth, NEAR, clamp(prop.size * 0.75, 3, 14));
        const sizeOpacity = mesh ? 1 : nearOpacity * fade(extent, 0.8, 2.4);
        const haze = 1 - clamp(range / (summit ? 1800 : 1100), 0, 0.58);
        const shelter = (screenShelter[prop.kind] || 0) * prop.size;
        const room = shelter && range < focusDepth + shelter * 2 + 3
          ? foregroundOpacity(cameraPoint(atX, atY + shelter * 0.82, atZ), shelter, focusDepth) : 1;
        const opacity = sizeOpacity * haze * room * (1 - fade(range, viewRange * 0.80, viewRange));
        const order = Math.hypot(atX - state.x, atY - actorY, atZ - state.z);
        if (opacity > 0.002) entries.push({ prop, at, scale, range, opacity, order });
      }
      const firstProp = firstSceneryAt(props, camera.z - DISTANT_BEACON_RANGE - 4);
      for (let index = firstProp; index < props.length; index += 1) {
        const prop = props[index];
        if (prop.z > camera.z + DISTANT_BEACON_RANGE + 4) break;
        queueProp(prop, cloudPresence);
      }
      if (upperPresence > 0) {
        for (const cloud of upperClouds(camera.x, camera.y, camera.z)) queueProp(cloud, upperPresence);
      }
      for (const obstacle of obstacles) {
        const middle = obstacle.height * 0.5;
        const range = Math.hypot(obstacle.x - camera.x, middle - camera.y, obstacle.z - camera.z);
        const radius = Math.hypot(obstacle.halfX, middle, obstacle.halfZ);
        if (range < 940 && intersectsView(cameraPoint(obstacle.x, middle, obstacle.z), radius)) {
          let opacity = (1 - clamp(range / 1100, 0, 0.58)) * (1 - fade(range, 780, 940));
          if (state.mode === 'earth' || state.realm === 'void') {
            const clearance = Math.hypot(
              Math.max(0, Math.abs(camera.x - obstacle.x) - obstacle.halfX),
              Math.max(0, -camera.y, camera.y - obstacle.height),
              Math.max(0, Math.abs(camera.z - obstacle.z) - obstacle.halfZ)
            );
            opacity *= fade(clearance, 0.35, 2.2);
          }
          const order = Math.hypot(obstacle.x - state.x, middle - actorY, obstacle.z - state.z);
          if (opacity > 0.002) entries.push({ prop: obstacle, range, opacity, order, isWall: true });
        }
      }
      // Ordering around the tracked actor keeps neighboring props from swapping as the camera orbits in place.
      entries.sort((a, b) => b.order - a.order);
      for (const entry of entries) {
        ctx.globalAlpha = entry.opacity;
        if (entry.isWall) wall(entry.prop);
        else sceneProp(entry, reducedMotion);
      }
      ctx.globalAlpha = 1;

      if (['blood', 'line', 'thunder'].includes(state.mode)) {
        trail.unshift({ x: state.x, y: state.y, z: state.z });
        if (trail.length > 9) trail.pop();
        if (state.mode === 'blood' && !reducedMotion) {
          for (let i = trail.length - 1; i >= 1; i -= 1) hero(state, true, 0.11, trail[i]);
        }
      } else {
        trail.length = 0;
      }
      atmosphere(state, reducedMotion, fast);
      hero(state, reducedMotion);

      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);
      if (paperTexture) {
        ctx.globalAlpha = 0.41;
        ctx.fillStyle = paperTexture;
        ctx.fillRect(0, 0, width, height);
        ctx.globalAlpha = 1;
      }
      presentFrame();
    }

    return { render };
  }

  window.WuScene = { create };
})();
