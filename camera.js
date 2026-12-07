(() => {
  "use strict";

  const PITCH_LIMITS = Object.freeze({ min: -Math.PI / 2, max: Math.PI / 2 });
  const OPTICAL_POLE = 1.52;
  const FOCUS_Y = 1.38;
  const HERO_HEIGHT = 2.24;
  const CROP_Y = .58;
  const NEUTRAL_PITCH = .17;
  const CAMERA_CLEARANCE = .3;
  const WALL_PADDING = .72;
  const MIN_BOOM_DISTANCE = .72;
  const WALL_APPROACH_RADIUS = 6.4;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  // Intersect the boom with a padded obstacle. A shallow graze starts to shorten
  // the boom before the lens can reach the solid wall.
  function wallLimit(pivot, direction, wall, distance) {
    let enter = 0;
    let exit = distance + WALL_PADDING;
    for (let axis = 0; axis < 3; axis += 1) {
      const origin = pivot[axis];
      const component = direction[axis];
      const [edgeA, edgeB] = wall[axis];
      if (Math.abs(component) < 1e-8) {
        if (origin < edgeA || origin > edgeB) return distance;
        continue;
      }
      const a = (edgeA - origin) / component;
      const b = (edgeB - origin) / component;
      enter = Math.max(enter, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
      if (enter >= exit) return distance;
    }
    if (enter >= distance) return distance;
    const grazing = clamp((exit - enter) / WALL_PADDING, 0, 1);
    const weight = grazing * grazing * (3 - 2 * grazing);
    return distance + (Math.max(MIN_BOOM_DISTANCE, enter) - distance) * weight;
  }

  function wallApproachLimit(pivot, direction, wall, distance) {
    const offset = pivot.map((value, axis) => value - clamp(value, wall[axis][0], wall[axis][1]));
    const gap = Math.hypot(...offset);
    if (gap >= WALL_APPROACH_RADIUS) return distance;

    // Start retracting near a wall before the turning boom can graze its face.
    const proximity = 1 - smoothstep(MIN_BOOM_DISTANCE, WALL_APPROACH_RADIUS, gap);
    const toward = gap ? -offset.reduce((sum, component, axis) => sum + component * direction[axis], 0) / gap : 1;
    const weight = proximity * (.42 + .58 * smoothstep(-1, .4, toward));
    const closeDistance = clamp(gap * 1.15, MIN_BOOM_DISTANCE, distance);
    return distance + (closeDistance - distance) * weight;
  }

  function smoothstep(low, high, value) {
    const ratio = clamp((value - low) / (high - low), 0, 1);
    return ratio * ratio * (3 - 2 * ratio);
  }

  function create(_bounds, obstacles) {
    const walls = obstacles.map((wall) => [
      [wall.x - wall.halfX - WALL_PADDING, wall.x + wall.halfX + WALL_PADDING],
      [-WALL_PADDING, wall.height + WALL_PADDING],
      [wall.z - wall.halfZ - WALL_PADDING, wall.z + wall.halfZ + WALL_PADDING],
    ]);
    const camera = {};
    let serial = -1;
    let distance = null;

    function update(state, width, height, rush, dt, { viewYaw, viewPitch } = {}) {
      const focusOffset = state.mode === "earth" ? .15 : FOCUS_Y;
      const altitude = Number.isFinite(state.y) ? Math.max(0, state.y) : 0;
      const focusY = altitude + focusOffset;
      const preferredDistance = 7.15 + rush * 2.8;
      const yaw = Number.isFinite(viewYaw) ? viewYaw : state.yaw || 0;
      const lookPitch = Number.isFinite(viewPitch) ? viewPitch : state.pitch || 0;
      const aimPitch = clamp(lookPitch, PITCH_LIMITS.min, PITCH_LIMITS.max);
      const poleWeight = smoothstep(.52, PITCH_LIMITS.max, Math.abs(aimPitch));
      const requestedPitch = aimPitch - NEUTRAL_PITCH * (1 - poleWeight) -
        Math.sign(aimPitch) * (PITCH_LIMITS.max - OPTICAL_POLE) * poleWeight;
      const clearance = Math.min(CAMERA_CLEARANCE, focusY * .6);
      const roomBelow = focusY - clearance;
      const up = Math.max(0, requestedPitch) / OPTICAL_POLE;
      const poleDistance = clamp(roomBelow / Math.sin(OPTICAL_POLE), preferredDistance * .72, preferredDistance);
      let limit = preferredDistance + (poleDistance - preferredDistance) * smoothstep(0, 1, up);
      const ceilingPitch = Math.min(OPTICAL_POLE, Math.asin(clamp(roomBelow / limit, 0, 1)));
      // Gradually compress upward input close to the ground instead of hitting an abrupt stop.
      const pitch = up > 0 ? ceilingPitch * up / (up + (ceilingPitch / OPTICAL_POLE) * (1 - up)) : requestedPitch;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const pivot = [state.x, focusY, state.z];
      const direction = [-sin * cp, -sp, -cos * cp];
      if (state.realm !== "void" && state.mode !== "earth") {
        for (const wall of walls) {
          const approachLimit = wallApproachLimit(pivot, direction, wall, preferredDistance);
          limit = wallLimit(pivot, direction, wall, Math.min(limit, approachLimit));
        }
      }

      const resetView = state.serial !== serial && state.event?.kind === "success" &&
        ["reset", "blink", "portal", "void"].includes(state.event.id);
      serial = state.serial;
      const recovery = -Math.expm1(-dt / .13);
      distance = distance === null || resetView ? limit : Math.min(limit, distance + (limit - distance) * recovery);

      return Object.assign(camera, {
        x: state.x + direction[0] * distance,
        y: focusY + direction[1] * distance,
        z: state.z + direction[2] * distance,
        yaw, pitch, cos, sin, cp, sp, distance, preferredDistance, focusY,
        focal: Math.min(height * (.96 - rush * .16), width * 1.4),
      });
    }

    return { update };
  }

  window.WuCamera = { create, FOCUS_Y, HERO_HEIGHT, CROP_Y, PITCH_LIMITS };
})();
