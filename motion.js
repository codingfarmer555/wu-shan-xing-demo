(function (root) {
  "use strict";

  const BOUNDS = { minX: -40000, maxX: 40000, minZ: -40000, maxZ: 52000 };
  const RANKS = [
    { id: 1, name: "凡人", summary: "行走、奔跑、跳跃与闪避" },
    { id: 2, name: "炼气", summary: "身法加快" },
    { id: 3, name: "筑基", summary: "解锁御剑" },
    { id: 4, name: "结丹", summary: "解锁飞遁" },
    { id: 5, name: "元婴", summary: "解锁瞬移" },
    { id: 6, name: "化神", summary: "解锁土遁、雷遁、赤脉遁与一线遁" },
    { id: 7, name: "炼虚", summary: "解锁虚空行走" },
  ];
  const LANDMARKS = [
    { id: "start", name: "问津亭", x: 0, z: 0, kind: "start" },
    { id: "west-portal", name: "山门阵", x: -12, z: 25, kind: "portal", to: "east-portal", radius: 10 },
    { id: "bamboo", name: "折竹径", x: 32, z: 75, kind: "bamboo" },
    { id: "earth-wall", name: "叠岩壁", x: 0, z: 175, kind: "wall" },
    { id: "bridge", name: "听泉桥", x: -42, z: 310, kind: "bridge" },
    { id: "ridge", name: "青石关", x: 32, z: 570, kind: "gate" },
    { id: "gully", name: "回风峡", x: -42, z: 1050, kind: "gully" },
    { id: "observatory", name: "悬星台", x: 66, z: 1720, kind: "tower" },
    { id: "east-portal", name: "望云阵", x: -12, z: 2825, kind: "portal", to: "west-portal", radius: 10 },
    { id: "peak", name: "天脊碑", x: 30, z: 3860, kind: "peak" },
    { id: "north-arch", name: "凌云关", x: -40, z: 6200, kind: "gate" },
    { id: "north-tower", name: "南斗台", x: 48, z: 10800, kind: "tower" },
    { id: "north-peak", name: "天阙碑", x: -60, z: 16600, kind: "peak" },
    { id: "east-tower", name: "东曜台", x: 8700, z: 5100, kind: "tower" },
    { id: "west-gate", name: "西麓亭", x: -7800, z: -2100, kind: "gate" },
    { id: "south-gate", name: "落霞关", x: 550, z: -11550, kind: "gate" },
    { id: "north-thunder-gate", name: "风雷阙", x: -45, z: 24000, kind: "gate" },
    { id: "north-cloud-stele", name: "云外碑", x: 60, z: 32600, kind: "peak" },
    { id: "west-waste-tower", name: "西荒台", x: -24100, z: -9000, kind: "tower" },
    { id: "east-bright-tower", name: "东离台", x: 27000, z: 9500, kind: "tower" },
  ];
  const OBSTACLES = [
    { id: "earth-wall", name: "叠岩壁", x: 0, z: 175, halfX: 38, halfZ: 8, height: 19, kind: "earth" },
  ];
  const FLIGHT_SPEEDS = {
    sword: { min: 10, max: 150, default: 32, step: 1 },
    flight: { min: 20, max: 520, default: 110, step: 1 },
  };
  const BOOST_FACTORS = { technique: 1.22, void: 1.35 };
  const ACTIONS = {
    jump: { rank: 1, title: "跃起" },
    dodge: { rank: 1, title: "闪避", duration: 0.36, speed: 20 },
    sword: { rank: 3, title: "御剑", speed: FLIGHT_SPEEDS.sword.default, altitude: 5, climb: 32 },
    flight: { rank: 4, title: "飞遁", speed: FLIGHT_SPEEDS.flight.default, altitude: 8, climb: 100 },
    blink: { rank: 5, title: "瞬移", range: 105 },
    earth: { rank: 6, title: "土遁", duration: 6, speed: 380,
      steer: 3.4, sideBias: 0.72, launch: 0.30 },
    thunder: { rank: 6, title: "雷遁", duration: 7.5, speed: 1080,
      steer: 5.7, sideBias: 0.58, launch: 0.55, altitude: 23, climb: 105, takeoffClimb: 82, pulses: 3 },
    blood: { rank: 6, title: "赤脉遁", duration: 8.5, speed: 1440,
      steer: 5.0, sideBias: 0.49, launch: 0.65, altitude: 29, climb: 126, takeoffClimb: 96 },
    line: { rank: 6, title: "一线遁", duration: 8.5, speed: 2100,
      steer: 4.5, sideBias: 0.42, launch: 0.66, altitude: 47, climb: 150, takeoffClimb: 124 },
    void: { rank: 7, title: "入虚" },
    portal: { rank: 1, title: "传送阵" },
  };
  const WALK_SPEED = 6.8;
  const RUN_SPEED = 10.5;
  const RUN_GAIT_SPEED = (WALK_SPEED + RUN_SPEED) * 0.5;
  const MOVING_GAIT_SPEED = 0.12;
  const VOID_SPEED = 58;
  const GRAVITY = 16;
  const PLAYER_RADIUS = 1.2;
  const AIM_PITCH_DEAD_ZONE = Math.PI / 90;
  const AIM_PITCH_MAX = Math.PI / 2;
  const AIM_POLE_FADE_START = 85 * Math.PI / 180;
  const AIM_POLE_LOCK = 89 * Math.PI / 180;
  const TECHNIQUE_FULL_LIFT_PITCH = 0.58;
  const FASTEST_AIR_TECHNIQUE_SPEED = Math.max(...Object.values(ACTIONS).filter((action) => action.steer && action.climb)
    .map((action) => action.speed));
  const GROUND_DESCENT_RESPONSE = 8;
  const GROUND_SETTLE_DISTANCE = 0.02;

  function create() {
    return {
      x: 0, y: 0, z: 0, yaw: 0, pitch: 0,
      rank: 1, mode: "ground", realm: "real", gait: "idle",
      speed: 0, peakSpeed: 0, distance: 0, transferDistance: 0, turnBrake: 1,
      event: null, serial: 0,
      vx: 0, vy: 0, vz: 0, elapsed: 0, remaining: 0, takeoffAltitude: null,
      lastForward: 0, lastStrafe: 0, returnMode: "ground",
      travelYaw: 0, travelX: 0, travelZ: 1, travelThrottle: 1, travelStartSpeed: null,
      realPosition: { x: 0, y: 0, z: 0 },
    };
  }

  function clamp(value, low, high) {
    return Math.min(high, Math.max(low, value));
  }

  function rankSpeedFactor(rank) {
    const level = Number.isInteger(rank) ? clamp(rank, 1, RANKS.length) : 1;
    return 1 + (level - 1) * 0.09;
  }

  function approach(value, target, maxDelta) {
    return value + clamp(target - value, -maxDelta, maxDelta);
  }

  function smoothstep(low, high, value) {
    const ratio = clamp((value - low) / (high - low), 0, 1);
    return ratio * ratio * (3 - 2 * ratio);
  }

  function boundedAxis(value) {
    return Number.isFinite(value) ? clamp(value, -1, 1) : 0;
  }

  function vector(yaw, forward, strafe) {
    const scale = Math.max(1, Math.hypot(forward, strafe));
    return {
      x: (Math.sin(yaw) * forward + Math.cos(yaw) * strafe) / scale,
      z: (Math.cos(yaw) * forward - Math.sin(yaw) * strafe) / scale,
    };
  }

  function intersects(wall, x, y, z, radius = PLAYER_RADIUS) {
    return y < wall.height &&
      Math.abs(x - wall.x) < wall.halfX + radius &&
      Math.abs(z - wall.z) < wall.halfZ + radius;
  }

  function canOccupy(x, y, z, passEarth) {
    return !OBSTACLES.some((wall) => !(passEarth && wall.kind === "earth") && intersects(wall, x, y, z));
  }

  function fitSurface(state) {
    state.y = Math.max(0, state.y);
    for (const wall of OBSTACLES) {
      if (!intersects(wall, state.x, state.y, state.z)) continue;
      const margin = PLAYER_RADIUS + 0.25;
      const exits = [
        { x: wall.x - wall.halfX - margin, z: state.z },
        { x: wall.x + wall.halfX + margin, z: state.z },
        { x: state.x, z: wall.z - wall.halfZ - margin },
        { x: state.x, z: wall.z + wall.halfZ + margin },
      ];
      exits.sort((a, b) =>
        Math.hypot(a.x - state.x, a.z - state.z) - Math.hypot(b.x - state.x, b.z - state.z));
      const exit = exits.find((candidate) => canOccupy(candidate.x, state.y, candidate.z, false));
      if (exit) {
        state.x = exit.x;
        state.z = exit.z;
      }
    }
  }

  function rememberRealPosition(state) {
    if (state.realm !== "real") return;
    state.realPosition.x = state.x;
    state.realPosition.y = state.y;
    state.realPosition.z = state.z;
  }

  function isGrounded(state) {
    return state.mode === "ground" && state.realm === "real" && state.y <= 0.02;
  }

  function updateGait(state, groundSpeed, boost) {
    if (!isGrounded(state)) {
      state.gait = "air";
    } else if (groundSpeed < MOVING_GAIT_SPEED) {
      state.gait = "idle";
    } else {
      const sprinting = boost || state.gait === "run";
      state.gait = sprinting && groundSpeed >= RUN_GAIT_SPEED * rankSpeedFactor(state.rank) ? "run" : "walk";
    }
  }

  function emit(state, id, kind, title, text, distance = 0, from = null) {
    state.serial += 1;
    state.event = { id, kind, title, text, distance, from, x: state.x, y: state.y, z: state.z };
    return kind !== "blocked";
  }

  function stopTimed(state) {
    state.remaining = 0;
    state.takeoffAltitude = null;
    if ((state.returnMode === "sword" || state.returnMode === "flight") &&
        state.rank >= ACTIONS[state.returnMode].rank && state.y > 0) {
      state.mode = state.returnMode;
    } else {
      state.mode = state.y > 0.02 ? "jump" : "ground";
    }
    state.returnMode = "ground";
    state.vx = 0;
    state.vy = 0;
    state.vz = 0;
    state.speed = 0;
    state.turnBrake = 1;
    fitSurface(state);
    updateGait(state, 0);
  }

  function exitVoid(state, announce) {
    const altitude = state.y;
    state.realm = "real";
    state.y = altitude < 1.5 ? 0 : altitude;
    stopTimed(state);
    rememberRealPosition(state);
    return announce && emit(state, "void", "success", "归于现世",
      "在对应坐标出虚，避开岩体后恢复现世交互。");
  }

  function act(state, id, axes) {
    if (id === "reset") {
      const { rank, serial } = state;
      Object.assign(state, create(), { rank, serial });
      return emit(state, id, "success", "回到问津亭", "坐标和行程已重置。");
    }
    if (!Object.hasOwn(ACTIONS, id)) return false;
    const action = ACTIONS[id];
    if (id === "void" && state.realm === "void") return exitVoid(state, true);
    if (state.realm === "void") {
      return emit(state, id, "blocked", "身在虚空", "现世术法与阵法无法在虚空层发动。");
    }
    if (state.rank < action.rank) {
      return emit(state, id, "blocked", action.title + "未解锁", "所需境界：" + RANKS[action.rank - 1].name + "。");
    }
    const activeTechnique = state.remaining > 0 ? ACTIONS[state.mode] : null;
    if (action.steer && state.mode === id && activeTechnique) {
      stopTimed(state);
      rememberRealPosition(state);
      return emit(state, id, "info", action.title + "已收势", "已停止遁行，可立即再施展。");
    }
    const switchingAirTechnique = Boolean(activeTechnique?.steer && activeTechnique.climb && action.steer && action.climb);
    if (activeTechnique && !switchingAirTechnique) {
      return emit(state, id, "blocked", "术势未收", "先收起当前术式，再使用这个动作。");
    }

    if (id === "jump") {
      if (state.mode !== "ground" || state.y > 0.02) return false;
      state.vy = 7.6 * rankSpeedFactor(state.rank);
      state.mode = "jump";
      state.gait = "air";
      return true;
    }

    if (id === "sword" || id === "flight") {
      if (state.mode === id) {
        state.returnMode = "ground";
        stopTimed(state);
        return emit(state, id, "info", "收势落地", "可在落地前发动其他允许的位移。");
      }
      const wasFlying = state.mode === "sword" || state.mode === "flight";
      state.mode = id;
      state.gait = "air";
      if (!wasFlying && state.y < action.altitude) {
        state.takeoffAltitude = action.altitude;
        state.vy = Math.max(0, state.vy);
      }
      rememberRealPosition(state);
      return emit(state, id, "success", action.title, "使用移动与升降键调整位置，按住 Shift 提速。");
    }

    if (id === "blink") {
      const from = { x: state.x, y: state.y, z: state.z };
      const heading = vector(state.yaw, 1, 0);
      const rankFactor = rankSpeedFactor(state.rank);
      const range = action.range * rankFactor;
      const target = {
        x: clamp(state.x + heading.x * range, BOUNDS.minX, BOUNDS.maxX),
        y: state.y,
        z: clamp(state.z + heading.z * range, BOUNDS.minZ, BOUNDS.maxZ),
      };
      if (state.mode === "flight" || state.mode === "sword") {
        target.y += Math.sin(state.pitch) * 32 * rankFactor;
      }
      fitSurface(target);
      const distance = Math.hypot(target.x - from.x, target.y - from.y, target.z - from.z);
      if (distance < 1) {
        return emit(state, id, "blocked", "瞬移受阻", "已到达场地边界。");
      }
      Object.assign(state, target);
      state.transferDistance += distance;
      rememberRealPosition(state);
      return emit(state, id, "success", action.title, "沿视线瞬间换位，路程计入瞬移。", distance, from);
    }

    if (id === "portal") {
      const source = LANDMARKS.find((landmark) => landmark.kind === "portal" &&
        Math.hypot(state.x - landmark.x, state.z - landmark.z) <= landmark.radius);
      if (!source || state.mode !== "ground" || state.y > 0.5) {
        return emit(state, id, "blocked", "未接入传送阵", "落地后进入山门阵或望云阵的阵圈。");
      }
      const destination = LANDMARKS.find((landmark) => landmark.id === source.to);
      const from = { x: state.x, y: state.y, z: state.z };
      state.x = destination.x;
      state.z = destination.z;
      state.vx = 0;
      state.vz = 0;
      state.speed = 0;
      state.turnBrake = 1;
      state.gait = "idle";
      const distance = Math.hypot(destination.x - from.x, destination.z - from.z);
      state.transferDistance += distance;
      rememberRealPosition(state);
      return emit(state, id, "success", source.name + " → " + destination.name, "阵法锚点已贯通。", distance, from);
    }

    if (id === "void") {
      rememberRealPosition(state);
      state.returnMode = state.mode;
      state.mode = "void";
      state.realm = "void";
      state.gait = "air";
      state.vx = 0;
      state.vy = 0;
      state.vz = 0;
      state.speed = 0;
      state.turnBrake = 1;
      return emit(state, id, "success", "遁入虚空", "现世可见。沿虚空坐标行走，再次施术回到现世。");
    }

    if (id === "earth" && (state.mode !== "ground" || state.y > 0.5)) {
      return emit(state, id, "blocked", "土遁需要触地", "先落地，再循土脉穿过岩壁。");
    }
    if (id === "dodge" && state.mode !== "ground" && state.mode !== "jump") {
      return emit(state, id, "blocked", "闪避需要解除飞行", "落地或从跳跃中发动闪避。");
    }
    const takingOffFromGround = isGrounded(state);
    if (switchingAirTechnique) {
      const speedScale = state.travelThrottle * state.turnBrake;
      // This starts the new launch in world metres per second, including rank and any held boost.
      state.travelStartSpeed = Math.hypot(state.vx, state.vz) / speedScale;
    } else {
      state.returnMode = state.mode;
      state.travelYaw = state.yaw;
      state.travelThrottle = 1;
      state.travelStartSpeed = null;
      state.turnBrake = 1;
      const forward = axes ? boundedAxis(axes.forward) : state.lastForward;
      const strafe = axes ? boundedAxis(axes.strafe) : state.lastStrafe;
      const useInputHeading = id === "dodge" && (forward || strafe);
      const heading = useInputHeading
        ? vector(state.yaw, forward, strafe)
        : vector(state.yaw, 1, 0);
      state.travelX = heading.x;
      state.travelZ = heading.z;
    }
    state.mode = id;
    state.gait = "air";
    state.remaining = action.duration;
    state.elapsed = 0;
    if (id === "earth") state.y = -0.8;
    if (action.altitude && !switchingAirTechnique) {
      state.takeoffAltitude = takingOffFromGround ? action.altitude : null;
    }
    if (action.altitude && takingOffFromGround) {
      state.vy = Math.max(0, state.vy);
    }
    rememberRealPosition(state);
    const details = {
      dodge: "沿移动方向快速错身。",
      earth: "沿土脉穿行，可转向穿过岩壁。",
      thunder: "三段电脉推进，随视线转向。",
      blood: "以连续高速飞行，随视线转向。",
      line: "沿视线高速飞行，可立即转向和升降。",
    };
    return emit(state, id, "success", action.title, details[id]);
  }

  function setRank(state, rank) {
    if (!Number.isInteger(rank) || rank < 1 || rank > RANKS.length) return false;
    if (state.rank === rank) return true;
    state.rank = rank;
    if (state.realm === "void" && rank < ACTIONS.void.rank) exitVoid(state, false);
    if (ACTIONS[state.mode]?.rank > rank) {
      state.returnMode = "ground";
      stopTimed(state);
    }
    rememberRealPosition(state);
    return emit(state, "rank", "info", RANKS[rank - 1].name, RANKS[rank - 1].summary + "。");
  }

  function steerVelocity(state, axes, maxSpeed, acceleration, dt) {
    const side = vector(state.yaw, axes.forward, axes.strafe);
    const velocityChange = acceleration * dt;
    state.vx = approach(state.vx, side.x * maxSpeed, velocityChange);
    state.vz = approach(state.vz, side.z * maxSpeed, velocityChange);
  }

  function updateTurnBrake(state, unbrakedSpeed, headingError, dt, fullEffectSpeed = 400) {
    const fast = smoothstep(80, fullEffectSpeed, unbrakedSpeed);
    const sharp = smoothstep(0.24, 1.22, Math.abs(headingError));
    const target = 1 - 0.78 * fast * sharp;
    const response = target < state.turnBrake ? 0.06 : 0.22;
    state.turnBrake += (target - state.turnBrake) * -Math.expm1(-dt / response);
    if (Math.abs(state.turnBrake - target) < 0.001) state.turnBrake = target;
  }

  function flightAimPitch(pitch) {
    if (!Number.isFinite(pitch)) return 0;
    const amount = clamp(Math.abs(pitch), AIM_PITCH_DEAD_ZONE, AIM_PITCH_MAX) - AIM_PITCH_DEAD_ZONE;
    return Math.sign(pitch) * AIM_PITCH_MAX * (amount / (AIM_PITCH_MAX - AIM_PITCH_DEAD_ZONE));
  }

  function flightHorizontalComponent(pitch) {
    const poleFade = smoothstep(AIM_POLE_FADE_START, AIM_POLE_LOCK, Math.abs(pitch));
    return Math.cos(pitch) * (1 - poleFade);
  }

  function steerVerticalVelocity(state, desiredLift, response, dt) {
    const groundRoom = Math.max(0, state.y);
    const descentLimit = groundRoom * GROUND_DESCENT_RESPONSE;
    const target = Math.max(desiredLift, -descentLimit);
    const easedLift = state.vy + (target - state.vy) * -Math.expm1(-dt / response);
    state.vy = Math.max(easedLift, -descentLimit);
    // Finish the last few centimetres through integration so distance remains accurate.
    if (desiredLift < 0 && groundRoom < GROUND_SETTLE_DISTANCE) {
      state.vy = Math.max(desiredLift, -groundRoom / dt);
    } else if (desiredLift === 0 && Math.abs(state.vy) < 0.08) {
      state.vy = 0;
    }
  }

  function steerFlight(state, axes, input, rankFactor, dt) {
    const settings = FLIGHT_SPEEDS[state.mode];
    const action = ACTIONS[state.mode];
    const chosenSpeed = Number.isFinite(input?.flightSpeed) ? input.flightSpeed : settings.default;
    const cruise = clamp(chosenSpeed, settings.min, settings.max);
    const unbrakedSpeed = (input?.flightBoost ? settings.max : cruise) * rankFactor;
    const forward = axes.forward < 0 ? axes.forward * 0.63 : axes.forward;
    const strafe = axes.strafe * 0.76;
    const inputScale = Math.max(1, Math.hypot(forward, strafe));
    const pitch = flightAimPitch(state.pitch);
    const horizontalForward = forward * flightHorizontalComponent(pitch);
    const direction = vector(state.yaw, horizontalForward / inputScale, strafe / inputScale);
    const directionLength = Math.hypot(direction.x, direction.z);
    const moving = directionLength > 0;
    const horizontalSpeed = Math.hypot(state.vx, state.vz);
    const headingError = moving && horizontalSpeed > 0.12
      ? Math.atan2(direction.x * state.vz - direction.z * state.vx, direction.x * state.vx + direction.z * state.vz)
      : 0;
    const speedBasis = Math.max(horizontalSpeed, unbrakedSpeed * directionLength);
    updateTurnBrake(state, speedBasis, headingError, dt, Math.min(400, settings.max * rankFactor));
    const speed = unbrakedSpeed * state.turnBrake;
    const slowsToCruise = horizontalSpeed > speed * directionLength;
    const throttleResponse = input?.flightBoost ? 0.2 : 0.14;
    const responseTime = !moving || slowsToCruise ? 0.075 : throttleResponse;
    const blend = -Math.expm1(-dt / responseTime);
    state.vx += (direction.x * speed - state.vx) * blend;
    state.vz += (direction.z * speed - state.vz) * blend;
    if (!moving && Math.hypot(state.vx, state.vz) < 0.12) state.vx = state.vz = 0;

    const climb = action.climb * rankFactor * clamp(Math.sqrt(cruise / settings.default), 0.58, 1);
    const longitudinalSpeed = speed * forward / inputScale;
    const aimedLift = Math.sin(pitch) * longitudinalSpeed;
    const commandedLift = axes.lift !== 0 ? axes.lift * climb : clamp(aimedLift, -climb, climb);
    if (commandedLift !== 0) state.takeoffAltitude = null;
    const takeoffRemaining = Number.isFinite(state.takeoffAltitude) ? state.takeoffAltitude - state.y : 0;
    const takingOff = takeoffRemaining > 0.05;
    if (!takingOff) state.takeoffAltitude = null;
    const desiredLift = takingOff ? Math.min(action.climb, takeoffRemaining * 5) * rankFactor : commandedLift;
    steerVerticalVelocity(state, desiredLift, desiredLift === 0 ? 0.08 : 0.12, dt);
    if (takingOff) state.vy = Math.min(state.vy, takeoffRemaining * 6 * rankFactor);
  }

  function timedVelocity(state, axes, boost, rankFactor, dt) {
    const action = ACTIONS[state.mode];
    state.elapsed += dt;
    if (!action.steer) {
      state.turnBrake = 1;
      state.vx = state.travelX * action.speed * rankFactor;
      state.vz = state.travelZ * action.speed * rankFactor;
      state.vy = state.y > 0 ? state.vy - GRAVITY * dt : 0;
      return;
    }

    const acceleration = smoothstep(0, action.launch, state.elapsed);
    const throttle = 1 + Math.min(0, axes.forward) * 0.7;
    state.travelThrottle += (throttle - state.travelThrottle) * -Math.expm1(-dt / 0.2);
    const pitch = action.climb ? flightAimPitch(state.pitch) : 0;
    const horizontal = flightHorizontalComponent(pitch);
    let cruise = action.speed * rankFactor * (boost ? BOOST_FACTORS.technique : 1) * horizontal;
    if (action.pulses) {
      const wave = state.elapsed / action.duration * Math.PI * action.pulses;
      cruise *= 0.48 + 0.52 * Math.sin(wave) ** 2;
    }
    const carryLimit = FASTEST_AIR_TECHNIQUE_SPEED * rankFactor * BOOST_FACTORS.technique * horizontal;
    const startSpeed = state.travelStartSpeed === null ? cruise * 0.12 : Math.min(state.travelStartSpeed, carryLimit);
    const unbrakedSpeed = (startSpeed + (cruise - startSpeed) * acceleration) * state.travelThrottle;
    const aim = state.yaw + axes.strafe * action.sideBias;
    const difference = Math.atan2(Math.sin(aim - state.travelYaw), Math.cos(aim - state.travelYaw));
    if (action.climb) updateTurnBrake(state, unbrakedSpeed, difference, dt);
    else state.turnBrake = 1;
    const maxTurn = action.steer * (1 + (1 - state.turnBrake) * 0.52) * dt;
    state.travelYaw += clamp(difference * -Math.expm1(-dt / 0.105), -maxTurn, maxTurn);
    state.travelX = Math.sin(state.travelYaw);
    state.travelZ = Math.cos(state.travelYaw);
    const speed = unbrakedSpeed * state.turnBrake;
    state.vx = state.travelX * speed;
    state.vz = state.travelZ * speed;
    if (!action.climb) {
      state.vy = 0;
      return;
    }

    const aimedLift = Math.sign(pitch) * smoothstep(0, TECHNIQUE_FULL_LIFT_PITCH, Math.abs(pitch));
    const lift = axes.lift !== 0 ? axes.lift : aimedLift;
    if (lift !== 0) state.takeoffAltitude = null;
    const takeoffRemaining = Number.isFinite(state.takeoffAltitude) ? state.takeoffAltitude - state.y : 0;
    const takingOff = takeoffRemaining > 0.05;
    if (!takingOff) state.takeoffAltitude = null;
    const targetLift = (takingOff ? Math.min(action.takeoffClimb, takeoffRemaining * 6) : lift * action.climb) * rankFactor;
    steerVerticalVelocity(state, targetLift, takingOff ? 0.12 : 0.09, dt);
    if (takingOff) state.vy = Math.min(state.vy, takeoffRemaining * 7 * rankFactor);
  }

  function integrate(state, dt) {
    const moveX = state.vx * dt;
    const moveZ = state.vz * dt;
    const moveY = state.vy * dt;
    const steps = Math.max(1, Math.ceil(Math.hypot(moveX, moveZ, moveY) / 6));
    const passEarth = state.mode === "earth";
    const free = state.realm === "void";
    const minY = passEarth ? -0.8 : 0;
    for (let index = 0; index < steps; index += 1) {
      const x = clamp(state.x + moveX / steps, BOUNDS.minX, BOUNDS.maxX);
      const z = clamp(state.z + moveZ / steps, BOUNDS.minZ, BOUNDS.maxZ);
      const y = Math.max(minY, state.y + moveY / steps);
      if (free || canOccupy(state.x, y, state.z, passEarth)) state.y = y;
      if (free || canOccupy(x, state.y, state.z, passEarth)) state.x = x;
      if (free || canOccupy(state.x, state.y, z, passEarth)) state.z = z;
    }
  }

  function step(state, input, dt) {
    if (!Number.isFinite(dt) || dt <= 0) return state;
    dt = Math.min(dt, 0.1);
    const axes = {
      forward: boundedAxis(input?.forward),
      strafe: boundedAxis(input?.strafe),
      lift: boundedAxis(input?.lift),
    };
    state.lastForward = axes.forward;
    state.lastStrafe = axes.strafe;
    const rankFactor = rankSpeedFactor(state.rank);
    const groundedMovement = isGrounded(state);
    const flying = state.mode === "sword" || state.mode === "flight";
    const timed = state.remaining > 0;
    const movementStep = timed ? Math.min(dt, state.remaining) : dt;
    if (timed) {
      timedVelocity(state, axes, input?.flightBoost, rankFactor, movementStep);
    } else if (flying) {
      steerFlight(state, axes, input, rankFactor, dt);
    } else if (state.mode === "void") {
      state.turnBrake = 1;
      const pace = VOID_SPEED * rankFactor * (input?.flightBoost ? BOOST_FACTORS.void : 1);
      steerVelocity(state, axes, pace, 160, dt);
      state.vy = approach(state.vy, axes.lift * 36 * rankFactor, 110 * dt);
    } else {
      state.turnBrake = 1;
      const pace = (input?.boost ? RUN_SPEED : WALK_SPEED) * rankFactor;
      steerVelocity(state, axes, pace, 48, dt);
      state.vy = state.mode === "jump" ? state.vy - GRAVITY * dt : 0;
    }
    const x = state.x;
    const y = state.y;
    const z = state.z;
    integrate(state, movementStep);
    if (flying || (timed && ACTIONS[state.mode].climb)) {
      if (Math.abs(state.x - x - state.vx * movementStep) > 1e-5) state.vx = 0;
      if (Math.abs(state.y - y - state.vy * movementStep) > 1e-5) state.vy = 0;
      if (Math.abs(state.z - z - state.vz * movementStep) > 1e-5) state.vz = 0;
    }
    const movement = Math.hypot(state.x - x, state.y - y, state.z - z);
    state.distance += movement;
    state.speed = movement / movementStep;
    state.peakSpeed = Math.max(state.peakSpeed, state.speed);

    if (state.mode === "jump" && state.y <= 0 && state.vy <= 0) {
      state.mode = "ground";
      state.vy = 0;
    }
    if (timed) {
      state.remaining = Math.max(0, state.remaining - movementStep);
      if (state.remaining <= 0.000001) stopTimed(state);
    }
    const groundSpeed = groundedMovement ? Math.hypot(state.x - x, state.z - z) / movementStep : 0;
    updateGait(state, groundSpeed, input?.boost);
    rememberRealPosition(state);
    return state;
  }

  const api = { create, step, act, setRank, rankSpeedFactor, RANKS, LANDMARKS, BOUNDS, OBSTACLES, ACTIONS, FLIGHT_SPEEDS, BOOST_FACTORS };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.WuMotion = api;
})(typeof window === "undefined" ? globalThis : window);
