(() => {
  "use strict";

  const ACTIONS = [
    { id: "jump", key: " ", label: "空格", name: "跳跃", rank: 1 },
    { id: "dodge", label: "Shift", name: "闪避", rank: 1 },
    { id: "sword", key: "f", label: "F", name: "御器", rank: 3, toggle: true },
    { id: "flight", key: "g", label: "G", name: "飞遁", rank: 4, toggle: true },
    { id: "blink", key: "q", label: "Q", name: "瞬移", rank: 5 },
    { id: "earth", key: "z", label: "Z", name: "土遁", rank: 6, toggle: true },
    { id: "thunder", key: "x", label: "X", name: "雷遁", rank: 6, toggle: true },
    { id: "blood", key: "c", label: "C", name: "赤脉遁", rank: 6, toggle: true },
    { id: "line", key: "v", label: "V", name: "一线遁", rank: 6, toggle: true },
    { id: "void", key: "t", label: "T", name: "虚空", rank: 7, toggle: true },
    { id: "portal", key: "p", label: "P", name: "传送阵", rank: 1 },
  ];

  const MODES = {
    ground: "步行", jump: "跳跃", dodge: "闪避", sword: "御器飞行", flight: "飞遁",
    earth: "土遁", thunder: "雷遁", blood: "赤脉遁", line: "一线遁", void: "行于虚空",
  };
  const GROUND_MOTIONS = { idle: "站立", walk: "步行", run: "奔跑" };
  const LIFT_MODES = new Set(["sword", "flight", "void", "thunder", "blood", "line"]);

  const byId = (id) => document.getElementById(id);
  let canvas = byId("landscape");
  const notice = byId("notice");
  const trial = byId("trial");
  const help = byId("help");
  const appearanceDialog = byId("appearance");
  const portraitCanvas = byId("hero-portrait");
  const portraitAngle = byId("portrait-angle");
  const lookButton = byId("look-button");
  const flightControls = byId("flight-controls");
  const reducedMotion = byId("reduce-motion");
  const graphicsQuality = byId("graphics-quality");
  const noPointerLock = byId("follow-without-lock");
  const sensitivityInput = byId("mouse-sensitivity");
  const sensitivityValue = byId("mouse-sensitivity-value");
  const touchRun = byId("touch-run-descend");
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  reducedMotion.checked = motionPreference.matches;

  if (!window.WuMotion || !window.WuCamera || !window.WuScene || !window.WuMap) {
    notice.textContent = "试场文件加载失败。请把 index.html 与其余试场文件放在同一文件夹。";
    notice.hidden = false;
    return;
  }

  const { create, step, act, setRank, rankSpeedFactor, RANKS, LANDMARKS, BOUNDS, FLIGHT_SPEEDS } = window.WuMotion;
  const techniqueKeys = { earth: "Z", thunder: "X", blood: "C", line: "V" };
  const techniqueProgress = byId("technique-progress");
  const mapToggle = byId("map-toggle");
  const { create: createMap, project: projectMap, headings: mapHeadings } = window.WuMap;
  const selectMapView = createMap(BOUNDS);
  const { min: DOWN_PITCH, max: UP_PITCH } = window.WuCamera.PITCH_LIMITS;
  const state = create();
  let scene;
  try {
    scene = window.WuJadeScene?.create(canvas);
  } catch (error) {
    console.warn("青绿行卷三维场景初始化失败", error);
  }
  if (!scene) {
    const fallback = canvas.cloneNode();
    canvas.replaceWith(fallback);
    canvas = fallback;
    scene = window.WuScene.create(canvas);
    byId("graphics-mode").hidden = false;
  } else {
    trial.dataset.renderer = "webgl";
    if (scene.style) trial.dataset.scenery = scene.style;
  }
  const appearance = { gender: "male", outfit: "jade" };
  const modalOpen = () => help.open || appearanceDialog.open;
  let portrait;
  const held = new Set();
  const touchHeld = new Set();
  const shiftKeys = new Set();
  const altKeys = new Set();
  const byKey = new Map(ACTIONS.filter((action) => action.key).map((action) => [action.key, action]));
  const movementKeys = new Set(["w", "a", "s", "d", "e", " ", "arrowleft", "arrowright", "arrowup", "arrowdown"]);
  const formatNumber = new Intl.NumberFormat("zh-CN");
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const meters = (value) => `${formatNumber.format(Math.round(value))} 米`;
  const LOOK_RESPONSE = .034;
  const MAX_LOOK_BUFFER = .46;
  const MAX_LOOK_RATE = 7.6;
  const MAX_LOOK_STEP = .105;
  const MAX_PITCH_RATE = 5.2;
  const MAX_PITCH_STEP = .064;
  const MAX_MOUSE_PACKET = 420;
  const SHIFT_HOLD_MS = 180;
  const VIEW_RECENTER_TIME = .12;
  const SENSITIVITY_KEY = "wu-shan-xing.mouse-sensitivity";
  const POINTER_MODE_KEY = "wu-shan-xing.follow-without-lock";
  const GRAPHICS_KEY = "wu-shan-xing.graphics-quality";
  const showGraphicsDiagnostics = new URLSearchParams(window.location?.search || "").get("stats") === "1";
  let touchLook = null;
  let followPoint = null;
  let lookMode = "free";
  let lookLockedAt = -Infinity;
  let pendingYaw = 0;
  let pendingPitch = 0;
  let viewYawOffset = 0;
  let viewPitchOffset = 0;
  let shiftStart = 0;
  let shiftCanDodge = false;
  let lastSerial = state.serial;
  let noticeUntil = 0;
  let lastFrame = 0;
  let nextHudUpdate = 0;
  let showFullMap = false;
  let drawnMapView;
  let mapHeading;
  let mapSight;
  let displayedRank = 0;

  const elements = Object.fromEntries([
    "realm-name", "location-name", "location-hint", "speed", "motion-name", "distance", "height",
    "transfer", "peak-speed", "route-position", "route-facing", "route-guide", "route-boundary", "route-x", "route-z",
    "map-scale", "map-extent", "movement-hint", "look-hint", "rank-boost",
  ].map((id) => [id, byId(id)]));

  function loadNumber(key, initial) {
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== null && Number.isFinite(Number(stored))) return Number(stored);
    } catch {
      // A locally opened page can run with storage disabled.
    }
    return initial;
  }

  function saveNumber(key, value) {
    try {
      window.localStorage.setItem(key, String(value));
    } catch {
      // Live settings still work in the current session.
    }
  }

  for (const [name, values] of Object.entries({ gender: ["male", "female"], outfit: ["jade", "traveler"] })) {
    const key = `wu-shan-xing.hero.${name}`;
    const selected = loadNumber(key, 0) === 1 ? 1 : 0;
    appearance[name] = values[selected];
    for (const input of appearanceDialog.querySelectorAll(`input[name="${name}"]`)) {
      input.checked = Number(input.value) === selected;
      input.addEventListener("change", () => {
        if (!input.checked) return;
        const selection = Number(input.value);
        appearance[name] = values[selection];
        saveNumber(key, selection);
      });
    }
  }

  function updateSensitivity(value) {
    const percent = clamp(Math.round(value / 5) * 5, 20, 180);
    sensitivityInput.value = String(percent);
    sensitivityInput.setAttribute("aria-valuetext", `${percent}%`);
    sensitivityValue.textContent = `${percent}%`;
  }

  updateSensitivity(loadNumber(SENSITIVITY_KEY, 70));
  sensitivityInput.addEventListener("input", () => updateSensitivity(sensitivityInput.valueAsNumber));
  sensitivityInput.addEventListener("change", () => saveNumber(SENSITIVITY_KEY, sensitivityInput.value));
  noPointerLock.checked = loadNumber(POINTER_MODE_KEY, 0) === 1;
  noPointerLock.addEventListener("change", () => saveNumber(POINTER_MODE_KEY, Number(noPointerLock.checked)));
  if (graphicsQuality) {
    const quality = loadNumber(GRAPHICS_KEY, 0);
    graphicsQuality.value = [0, 1, 2].includes(quality) ? String(quality) : "0";
    graphicsQuality.addEventListener("change", () => saveNumber(GRAPHICS_KEY, graphicsQuality.value));
  }

  const speedInputs = Object.fromEntries(Object.entries(FLIGHT_SPEEDS).map(([mode, limits]) => {
    const input = byId(`${mode}-speed`);
    const label = byId(`${mode}-speed-value`);
    const key = `wu-shan-xing.cruise.${mode}`;
    input.min = limits.min;
    input.max = limits.max;
    input.step = limits.step;
    const updateLabel = () => {
      const text = `${formatNumber.format(Math.round(input.valueAsNumber * rankSpeedFactor(state.rank)))} 米／秒`;
      label.textContent = text;
      input.setAttribute("aria-valuetext", text);
    };
    const setValue = (speed) => {
      input.value = String(clamp(Math.round(speed), limits.min, limits.max));
      updateLabel();
    };
    const save = () => saveNumber(key, input.value);
    setValue(loadNumber(key, limits.default));
    input.addEventListener("input", () => setValue(input.valueAsNumber));
    input.addEventListener("change", save);
    input.addEventListener("pointerup", () => input.blur());
    return [mode, { input, setValue, updateLabel, save }];
  }));

  function createButton(className, key, name) {
    const button = document.createElement("button");
    const shortcut = document.createElement("kbd");
    const title = document.createElement("span");
    button.className = className;
    button.type = "button";
    shortcut.textContent = key;
    title.textContent = name;
    button.append(shortcut, title);
    return button;
  }

  const rankButtons = RANKS.map((rank) => {
    const button = createButton("rank", rank.id, rank.name);
    button.title = rank.summary;
    button.addEventListener("click", (event) => {
      chooseRank(rank.id);
      if (event.detail > 0) button.blur();
    });
    byId("rank-list").append(button);
    return { ...rank, button };
  });

  const actionButtons = ACTIONS.map((action) => {
    const button = createButton("action", action.label, action.name);
    button.addEventListener("click", (event) => {
      execute(action.id);
      if (event.detail > 0) button.blur();
    });
    byId("action-list").append(button);
    return { ...action, button };
  });

  function placeOnRoute(marker, point) {
    const left = `${point.left.toFixed(4)}%`;
    const top = `${point.top.toFixed(4)}%`;
    if (marker.style.left !== left) marker.style.left = left;
    if (marker.style.top !== top) marker.style.top = top;
  }

  const mapMarkers = LANDMARKS.map((landmark) => {
    const marker = document.createElement("span");
    marker.className = "route-marker";
    marker.dataset.portal = String(landmark.kind === "portal");
    marker.title = landmark.name;
    byId("route-markers").append(marker);
    return { marker, ...landmark };
  });

  function redrawMapExtent(view) {
    const northWest = projectMap(BOUNDS.minX, BOUNDS.maxZ, view);
    const southEast = projectMap(BOUNDS.maxX, BOUNDS.minZ, view);
    const boundary = elements["route-boundary"];
    placeOnRoute(boundary, northWest);
    boundary.style.width = `${southEast.left - northWest.left}%`;
    boundary.style.height = `${southEast.top - northWest.top}%`;
    for (const { x, z, marker } of mapMarkers) {
      marker.hidden = Math.hypot(x - view.x, z - view.z) > view.radius;
      if (!marker.hidden) placeOnRoute(marker, projectMap(x, z, view));
    }
    const guide = elements["route-guide"];
    guide.hidden = Math.abs(view.x) > view.radius;
    if (!guide.hidden) guide.style.left = `${projectMap(0, view.z, view).left}%`;
    const worldWidth = formatNumber.format((BOUNDS.maxX - BOUNDS.minX) / 1000);
    const worldHeight = formatNumber.format((BOUNDS.maxZ - BOUNDS.minZ) / 1000);
    const localRadius = view.radius < 1000 ? meters(view.radius) : `${formatNumber.format(view.radius / 1000)} 公里`;
    updateText("map-scale", showFullMap ? "全图" : "附近");
    updateText("map-extent", showFullMap ? `东西 ${worldWidth} × 南北 ${worldHeight} 公里` : `半径 ${localRadius}`);
  }

  function updateMap() {
    const view = selectMapView(state, showFullMap);
    if (view !== drawnMapView) {
      redrawMapExtent(view);
      drawnMapView = view;
    }
    const position = elements["route-position"];
    const facing = elements["route-facing"];
    const escaping = Boolean(techniqueKeys[state.mode] && state.remaining > 0);
    const { heading, sight, showSight } = mapHeadings(state, escaping, viewYawOffset);
    const point = projectMap(state.x, state.z, view);
    placeOnRoute(position, point);
    if (mapHeading !== heading) {
      position.style.setProperty("--heading", `${heading}rad`);
      mapHeading = heading;
    }
    const hideSight = !showSight;
    if (facing.hidden !== hideSight) facing.hidden = hideSight;
    if (showSight) {
      placeOnRoute(facing, point);
      if (mapSight !== sight) {
        facing.style.setProperty("--heading", `${sight}rad`);
        mapSight = sight;
      }
    }
  }

  mapToggle.addEventListener("click", () => {
    showFullMap = !showFullMap;
    mapToggle.setAttribute("aria-pressed", String(showFullMap));
    mapToggle.setAttribute("aria-label", showFullMap ? "切回附近地图" : "切换山域全图");
    mapToggle.textContent = showFullMap ? "附近" : "全图";
    updateHud(performance.now());
  });

  function updateText(id, text) {
    if (elements[id].textContent !== String(text)) elements[id].textContent = text;
  }

  function setData(element, key, value) {
    const text = String(value);
    if (element.dataset[key] !== text) element.dataset[key] = text;
  }

  function updateHud(now) {
    const present = state.realm === "real";
    const nearest = LANDMARKS.reduce((closest, landmark) => {
      const distance = Math.hypot(landmark.x - state.x, landmark.z - state.z);
      return distance < closest.distance ? { landmark, distance } : closest;
    }, { landmark: null, distance: Infinity });
    const label = nearest.distance < 155 ? nearest.landmark.name : "雾山山域";
    const pad = nearest.landmark?.kind === "portal" && nearest.distance <= (nearest.landmark.radius || 10);
    const activeRank = RANKS.find((rank) => rank.id === state.rank);
    const rankFactor = rankSpeedFactor(state.rank);
    const altitude = state.mode === "earth" ? state.y : Math.max(0, state.y);
    const cruising = Boolean(speedInputs[state.mode]);
    const boosting = !onFoot() && shiftKeys.size > 0;
    const releaseKey = techniqueKeys[state.mode];
    const escaping = Boolean(releaseKey && state.remaining > 0);
    const canLift = LIFT_MODES.has(state.mode);
    const autoBraking = state.turnBrake < .88;
    const vertical = Math.hypot(state.vx, state.vz) < .5 && Math.abs(state.vy) > .5
      ? state.vy > 0 ? "垂直爬升" : "垂直下降"
      : "";

    setData(trial, "realm", state.realm);
    setData(trial, "speed", state.speed >= 150 ? "fast" : "calm");
    setData(flightControls, "active", cruising ? state.mode : "");
    setData(flightControls, "boost", cruising && boosting);
    updateText("rank-boost", `×${rankFactor.toFixed(2)}`);
    updateLookHint();
    updateText("realm-name", present ? "现世" : "虚空 · 现世映照");
    updateText("location-name", label);
    updateText("location-hint", present ? (pad && state.mode === "ground" ? "临近阵眼，按 P 传送。" : `距${nearest.landmark.name} ${meters(nearest.distance)}`) : "坐标仍与现世对应，按 T 返回。");
    updateText("speed", formatNumber.format(Math.round(state.speed)));
    updateText("peak-speed", `${formatNumber.format(Math.round(state.peakSpeed))} 米／秒`);
    const motionName = state.mode === "ground" ? GROUND_MOTIONS[state.gait] || "步行" : MODES[state.mode];
    updateText("motion-name", escaping ? `${motionName} · ${state.remaining.toFixed(1)} 秒` : motionName);
    updateText("distance", meters(state.distance));
    updateText("height", meters(altitude));
    updateText("transfer", meters(state.transferDistance));
    updateText("route-x", `${state.x < 0 ? "西向" : "东向"} ${meters(Math.abs(state.x))}`);
    updateText("route-z", `${state.z < 0 ? "南向" : "北向"} ${meters(Math.abs(state.z))}`);
    const groundHint = "点按 Shift 闪避 · 按住 Shift 或 E 奔跑";
    let controlHint = state.mode === "ground" ? groundHint : activeRank.summary;
    if (cruising) {
      const baseSpeed = boosting ? FLIGHT_SPEEDS[state.mode].max : speedInputs[state.mode].input.valueAsNumber;
      const target = formatNumber.format(Math.round(baseSpeed * rankFactor));
      const cruise = autoBraking ? "转向收速" : `${boosting ? "提速" : "巡航"} ${target} 米／秒`;
      controlHint = `${vertical || cruise} · W + 鼠标领航 · 空格升 / E 降`;
    } else if (escaping) {
      const turnStatus = autoBraking ? "转向收速" : boosting ? "提速" : "鼠标领航";
      controlHint = `${canLift && vertical ? vertical : turnStatus} · ${canLift ? "抬头升 / 低头降" : "Shift 提速 / S 减速"} · ${releaseKey} 收术`;
    } else if (state.realm === "void") {
      controlHint = "Shift 提速 · 空格升 / E 降 · T 返回";
    }
    updateText("movement-hint", controlHint);
    techniqueProgress.hidden = !escaping;
    if (escaping) {
      techniqueProgress.max = window.WuMotion.ACTIONS[state.mode].duration;
      techniqueProgress.value = state.remaining;
    }
    updateMap();
    const touchLabel = canLift ? "降" : "跑";
    if (touchRun.textContent !== touchLabel) {
      touchRun.textContent = touchLabel;
      touchRun.setAttribute("aria-label", touchLabel === "跑" ? "按住奔跑" : "按住下降");
    }

    if (displayedRank !== state.rank) {
      displayedRank = state.rank;
      for (const { id, button } of rankButtons) button.setAttribute("aria-pressed", String(id === state.rank));
      for (const flight of Object.values(speedInputs)) flight.updateLabel();
    }
    for (const { id, name, rank, toggle, button } of actionButtons) {
      const locked = state.rank < rank;
      const canStop = escaping && id === state.mode;
      const title = locked ? `${name} · 第 ${rank} 阶解锁`
        : canStop ? `${name} · 再按收术` : id === "dodge" ? "点按 Shift 闪避" : name;
      if (button.disabled !== locked) button.disabled = locked;
      if (button.title !== title) button.title = title;
      if (toggle) {
        const pressed = String(id === "void" ? !present : id === state.mode);
        if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
      }
    }

    if (state.serial !== lastSerial && state.event) {
      lastSerial = state.serial;
      notice.dataset.kind = state.event.kind;
      notice.textContent = [state.event.title, state.event.text].filter(Boolean).join(" · ");
      notice.hidden = false;
      noticeUntil = now + (state.event.kind === "blocked" ? 2700 : 2200);
    }
    if (now > noticeUntil) notice.hidden = true;
  }

  function execute(id) {
    if (id === "reset") {
      clearInput();
      viewYawOffset = viewPitchOffset = 0;
    }
    const dodgeAxes = id === "dodge" ? { forward: down("w") - down("s"), strafe: down("d") - down("a") } : undefined;
    act(state, id, dodgeAxes);
    updateHud(performance.now());
  }

  function chooseRank(rank) {
    setRank(state, rank);
    updateHud(performance.now());
  }

  function onFoot() {
    return state.mode === "ground" || state.mode === "jump";
  }

  function keyboardCode(event, fallback) {
    return event.code && event.code !== "Unidentified" ? event.code : fallback;
  }

  window.addEventListener("keydown", (event) => {
    if (modalOpen() || event.metaKey || event.ctrlKey) return;
    const key = event.key.toLowerCase();
    if (key === "alt") {
      event.preventDefault();
      if (!altKeys.size) pendingYaw = pendingPitch = 0;
      altKeys.add(keyboardCode(event, "Alt"));
      updateLookHint();
      return;
    }
    if (event.altKey && !altKeys.size) return;
    if (key === "shift") {
      const code = keyboardCode(event, "Shift");
      if (!shiftKeys.size) {
        shiftStart = performance.now();
        shiftCanDodge = onFoot();
      }
      shiftKeys.add(code);
      return;
    }
    if (key === "tab") shiftCanDodge = false;
    if (key === "escape" && lookMode !== "free") {
      releaseLook();
      return;
    }
    const focused = document.activeElement;
    if (focused?.matches("input") && (key.startsWith("arrow") || key === " ")) return;
    if (focused?.matches("button") && (key === " " || key === "enter")) return;
    const throttle = speedInputs[state.mode];
    if (throttle && (key === "[" || key === "]")) {
      event.preventDefault();
      throttle.setValue(throttle.input.valueAsNumber + (key === "]" ? 5 : -5));
      if (!event.repeat) throttle.save();
      return;
    }
    const action = byKey.get(key);
    const rank = /^[1-7]$/.test(key) ? Number(key) : 0;
    if (!action && !rank && key !== "r" && !movementKeys.has(key)) return;
    event.preventDefault();
    if (movementKeys.has(key)) held.add(key);
    if (event.repeat) return;
    const rising = action?.id === "jump" && LIFT_MODES.has(state.mode);
    if (action && !rising) execute(action.id);
    if (rank) chooseRank(rank);
    if (key === "r") execute("reset");
  });

  window.addEventListener("keyup", (event) => {
    const key = event.key.toLowerCase();
    if (key === "shift") {
      if (!shiftKeys.delete(keyboardCode(event, "Shift")) || shiftKeys.size) return;
      const tapped = shiftCanDodge && onFoot() && performance.now() - shiftStart < SHIFT_HOLD_MS;
      shiftCanDodge = false;
      if (tapped) execute("dodge");
      return;
    }
    if (key === "alt") {
      if (!altKeys.delete(keyboardCode(event, "Alt")) || altKeys.size) return;
      event.preventDefault();
      pendingYaw = pendingPitch = 0;
      updateLookHint();
      return;
    }
    held.delete(key);
    if (key === "[" || key === "]") speedInputs[state.mode]?.save();
  });

  function clearInput() {
    held.clear();
    touchHeld.clear();
    shiftKeys.clear();
    altKeys.clear();
    shiftCanDodge = false;
    touchLook = null;
    followPoint = null;
    pendingYaw = pendingPitch = 0;
  }

  window.addEventListener("blur", clearInput);

  function setLookMode(mode) {
    lookMode = mode;
    followPoint = null;
    pendingYaw = pendingPitch = 0;
    if (mode === "locked") lookLockedAt = performance.now();
    trial.dataset.look = mode;
    lookButton.setAttribute("aria-pressed", String(mode !== "free"));
    lookButton.textContent = mode === "free" ? "跟随鼠标" : "释放视角";
    updateLookHint();
  }

  function updateLookHint() {
    const hint = ({
      free: window.matchMedia("(pointer: coarse)").matches ? "拖动视角" : "点击场景后移动鼠标",
      pending: "正在接管鼠标",
      locked: "Alt 自由视角 · Esc 释放",
      follow: "视角跟随场景内鼠标 · Esc 退出",
    })[lookMode];
    updateText("look-hint", altKeys.size ? "自由视角 · 松开 Alt 回正" : hint);
  }

  function releaseLook() {
    setLookMode("free");
    clearInput();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  function followWithoutLock() {
    if (lookMode === "pending") setLookMode("follow");
  }

  function beginLook() {
    if (lookMode !== "free" || modalOpen()) return;
    if (noPointerLock.checked || typeof canvas.requestPointerLock !== "function") {
      setLookMode("follow");
      return;
    }
    setLookMode("pending");
    try {
      canvas.requestPointerLock()?.catch(followWithoutLock);
    } catch {
      followWithoutLock();
    }
  }

  document.addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) {
      if (lookMode === "free" || modalOpen()) document.exitPointerLock();
      else setLookMode("locked");
    } else if (lookMode === "locked") {
      releaseLook();
    }
  });
  document.addEventListener("pointerlockerror", followWithoutLock);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) releaseLook();
  });

  lookButton.addEventListener("click", () => {
    lookButton.blur();
    if (lookMode === "free") beginLook();
    else releaseLook();
  });

  canvas.addEventListener("click", (event) => {
    if ((event.pointerType && event.pointerType !== "mouse") || event.sourceCapabilities?.firesTouchEvents) return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    beginLook();
  });

  function turn(deltaYaw, deltaPitch) {
    if (altKeys.size) {
      const offset = viewYawOffset + deltaYaw;
      viewYawOffset = Math.atan2(Math.sin(offset), Math.cos(offset));
      viewPitchOffset = clamp(state.pitch + viewPitchOffset + deltaPitch, DOWN_PITCH, UP_PITCH) - state.pitch;
      return;
    }
    state.yaw += deltaYaw;
    state.pitch = clamp(state.pitch + deltaPitch, DOWN_PITCH, UP_PITCH);
  }

  function recenterView(dt, maxYaw, maxPitch, room) {
    if (altKeys.size || (!viewYawOffset && !viewPitchOffset)) return;
    const blend = -Math.expm1(-dt / VIEW_RECENTER_TIME);
    const yaw = viewYawOffset * blend;
    const pitch = viewPitchOffset * blend;
    const normalized = Math.hypot(yaw / maxYaw, pitch / maxPitch);
    const scale = normalized > room ? room / normalized : 1;
    viewYawOffset -= yaw * scale;
    viewPitchOffset -= pitch * scale;
    if (Math.abs(viewYawOffset) < .00001) viewYawOffset = 0;
    if (Math.abs(viewPitchOffset) < .00001) viewPitchOffset = 0;
  }

  function queueLook(dx, dy, horizontal, vertical) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    pendingYaw += dx * horizontal;
    pendingPitch -= dy * vertical;
    const magnitude = Math.hypot(pendingYaw, pendingPitch);
    if (magnitude > MAX_LOOK_BUFFER) {
      pendingYaw *= MAX_LOOK_BUFFER / magnitude;
      pendingPitch *= MAX_LOOK_BUFFER / magnitude;
    }
  }

  function queueMouse(dx, dy) {
    const sensitivity = Number(sensitivityInput.value) / 100;
    queueLook(dx, dy, .0032 * sensitivity, .0029 * sensitivity);
  }

  function stepLook(dt, keyboardYaw, keyboardPitch) {
    if (dt <= 0) return;
    const blend = -Math.expm1(-dt / LOOK_RESPONSE);
    const maxYaw = Math.min(MAX_LOOK_RATE * dt, MAX_LOOK_STEP);
    const maxPitch = Math.min(MAX_PITCH_RATE * dt, MAX_PITCH_STEP);
    const yaw = pendingYaw * blend;
    const pitch = pendingPitch * blend;
    const totalYaw = yaw + keyboardYaw;
    const currentPitch = altKeys.size ? state.pitch + viewPitchOffset : state.pitch;
    const totalPitch = clamp(currentPitch + pitch + keyboardPitch, DOWN_PITCH, UP_PITCH) - currentPitch;
    const magnitude = Math.hypot(totalYaw / maxYaw, totalPitch / maxPitch);
    const scale = magnitude > 1 ? 1 / magnitude : 1;
    turn(totalYaw * scale, totalPitch * scale);
    pendingYaw -= yaw * scale;
    pendingPitch -= pitch * scale;
    recenterView(dt, maxYaw, maxPitch, Math.max(0, 1 - magnitude * scale));
    const updatedPitch = altKeys.size ? state.pitch + viewPitchOffset : state.pitch;
    if (Math.abs(pendingYaw) < .00001) pendingYaw = 0;
    if (Math.abs(pendingPitch) < .00001 ||
        (updatedPitch <= DOWN_PITCH && pendingPitch < 0) ||
        (updatedPitch >= UP_PITCH && pendingPitch > 0)) pendingPitch = 0;
  }

  document.addEventListener("mousemove", (event) => {
    if (lookMode !== "locked" || document.pointerLockElement !== canvas || document.hidden) return;
    const { movementX, movementY } = event;
    // Ignore implausible single packets, including jumps from cursor recentering or focus changes.
    const magnitude = Math.hypot(movementX, movementY);
    if (magnitude > MAX_MOUSE_PACKET || (performance.now() - lookLockedAt < 100 && magnitude > 130)) return;
    queueMouse(movementX, movementY);
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" || touchLook) return;
    canvas.setPointerCapture(event.pointerId);
    touchLook = { id: event.pointerId, x: event.clientX, y: event.clientY };
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });

  canvas.addEventListener("pointermove", (event) => {
    const point = { id: event.pointerId, x: event.clientX, y: event.clientY };
    if (touchLook?.id === event.pointerId) {
      queueLook(point.x - touchLook.x, point.y - touchLook.y, .0044, .0037);
      touchLook = point;
    } else if (lookMode === "follow" && event.pointerType === "mouse") {
      if (followPoint?.id === event.pointerId) {
        const dx = point.x - followPoint.x;
        const dy = point.y - followPoint.y;
        if (Math.hypot(dx, dy) <= MAX_MOUSE_PACKET) queueMouse(dx, dy);
      }
      followPoint = point;
    }
  });

  canvas.addEventListener("pointerleave", () => { followPoint = null; });
  canvas.addEventListener("lostpointercapture", () => { touchLook = null; });

  for (const button of document.querySelectorAll("[data-axis]")) {
    const axis = button.dataset.axis;
    button.addEventListener("pointerdown", (event) => {
      button.setPointerCapture(event.pointerId);
      touchHeld.add(axis);
    });
    button.addEventListener("lostpointercapture", () => touchHeld.delete(axis));
  }

  byId("open-help").addEventListener("click", (event) => {
    if (event.detail > 0) event.currentTarget.blur();
    releaseLook();
    help.showModal();
  });
  byId("open-appearance").addEventListener("click", (event) => {
    if (event.detail > 0) event.currentTarget.blur();
    releaseLook();
    appearanceDialog.showModal();
    if (portrait !== undefined) return;
    try {
      portrait = window.WuJadeScene?.createPortrait(portraitCanvas) || null;
    } catch (error) {
      portrait = null;
      console.warn("人物三维预览初始化失败", error);
    }
    if (portrait === null) {
      portraitCanvas.hidden = true;
      byId("portrait-angle-label").hidden = true;
      byId("portrait-unavailable").hidden = false;
    }
  });
  byId("reset-button").addEventListener("click", (event) => {
    execute("reset");
    if (event.detail > 0) event.currentTarget.blur();
  });

  const down = (key) => Number(held.has(key) || touchHeld.has(key));

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = lastFrame ? clamp((now - lastFrame) / 1000, 0, .1) : 1 / 60;
    lastFrame = now;
    if (appearanceDialog.open) {
      portrait?.render(dt, { ...appearance, reducedMotion: reducedMotion.checked }, portraitAngle.valueAsNumber * Math.PI / 180);
      return;
    }
    if (!help.open) {
      const lookDt = Math.min(dt, .05);
      stepLook(lookDt, (down("arrowright") - down("arrowleft")) * lookDt * 1.9,
        (down("arrowup") - down("arrowdown")) * lookDt * 1.4);
      const walking = onFoot();
      const shiftHeld = shiftKeys.size > 0;
      step(state, {
        forward: down("w") - down("s"), strafe: down("d") - down("a"),
        lift: Math.max(down(" "), down("lift-up")) - down("e"),
        boost: down("e") || (walking && shiftHeld && now - shiftStart >= SHIFT_HOLD_MS),
        flightSpeed: speedInputs[state.mode]?.input.valueAsNumber,
        flightBoost: shiftHeld && !walking,
      }, dt);
      if (!onFoot()) shiftCanDodge = false;
    }
    scene.render(state, dt, {
      ...appearance,
      reducedMotion: reducedMotion.checked,
      graphicsQuality: Number(graphicsQuality?.value || 0),
      viewYaw: state.yaw + viewYawOffset,
      viewPitch: clamp(state.pitch + viewPitchOffset, DOWN_PITCH, UP_PITCH),
    });
    if (now >= nextHudUpdate || state.serial !== lastSerial) {
      nextHudUpdate = now + 83;
      updateHud(now);
      if (showGraphicsDiagnostics && scene.diagnostics) {
        const { calls, triangles, width, height, shadows } = scene.diagnostics();
        setData(trial, "renderCalls", calls);
        setData(trial, "renderTriangles", triangles);
        setData(trial, "renderSize", `${width}x${height}`);
        setData(trial, "renderShadows", shadows);
      }
    } else {
      updateMap();
    }
  }

  setLookMode("free");
  updateHud(performance.now());
  requestAnimationFrame(frame);
})();
