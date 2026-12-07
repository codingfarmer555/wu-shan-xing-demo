(() => {
  "use strict";

  const FAST_MODES = new Set(["thunder", "blood", "line"]);
  const EXPLORE_MODES = new Set(["sword", "flight", "earth", "void"]);
  const OVERVIEW_INSET = .82;
  const LOCAL_EDGE = .78;
  const SECTOR_STEP = .56;

  function create(bounds) {
    const overview = {
      x: (bounds.minX + bounds.maxX) / 2,
      z: (bounds.minZ + bounds.maxZ) / 2,
      radius: Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / (2 * OVERVIEW_INSET),
    };
    let sector;
    let resetSerial;

    return (state, full) => {
      if (state.event?.id === "reset" && state.serial !== resetSerial) {
        resetSerial = state.serial;
        sector = undefined;
      }
      if (full) return overview;
      const radius = FAST_MODES.has(state.mode) ? 5000 : EXPLORE_MODES.has(state.mode) ? 2000 : 600;
      if (!sector || radius !== sector.radius || Math.hypot(state.x - sector.x, state.z - sector.z) > radius * LOCAL_EDGE) {
        const step = radius * SECTOR_STEP;
        sector = { x: Math.round(state.x / step) * step, z: Math.round(state.z / step) * step, radius };
      }
      return sector;
    };
  }

  function project(x, z, view) {
    return {
      left: 50 + 50 * (x - view.x) / view.radius,
      top: 50 - 50 * (z - view.z) / view.radius,
    };
  }

  function headings(state, escaping, viewYawOffset) {
    const heading = escaping && Number.isFinite(state.travelYaw) ? state.travelYaw : state.yaw;
    const sight = state.yaw + viewYawOffset;
    return { heading, sight, showSight: Math.cos(heading - sight) <= Math.cos(.04) };
  }

  const api = { create, project, headings };
  if (typeof module === "object" && module.exports) module.exports = api;
  if (globalThis.window) globalThis.window.WuMap = api;
})();
