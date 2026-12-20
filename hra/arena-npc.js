const storageKey = "baby-turtle-brawl:npc-v1";
const moves = ["approach", "retreat", "circle", "hold", "loot"];
const defaults = {
  near: [1, 3, 2, 4, .2],
  mid: [2, .8, 2, 4, .4],
  far: [6, .2, 1, 2, .8],
};
const directions = ["e", "se", "s", "sw", "w", "nw", "n", "ne"];

function range(distance) {
  return distance < 145 ? "near" : distance < 365 ? "mid" : "far";
}

function emptyRow() {
  return { counts: Array(moves.length).fill(0), shots: 0, total: 0 };
}

export function createNpcPolicy(storage, random = Math.random) {
  const rows = new Map();
  try {
    const saved = JSON.parse(storage?.getItem(storageKey) ?? "{}");
    for (const [key, row] of Object.entries(saved)) {
      if (!/^(near|mid|far)-(ready|low)$/.test(key) || !Array.isArray(row?.counts) ||
          row.counts.length !== moves.length || ![...row.counts, row.shots, row.total]
            .every(value => Number.isFinite(value) && value >= 0 && value <= 120)) continue;
      rows.set(key, row);
    }
  } catch {
    // Learning still works for the current page if storage is unavailable.
  }
  let unsaved = 0;
  const keyFor = (distance, ammo) => `${range(distance)}-${ammo < 3 ? "low" : "ready"}`;

  function save() {
    if (!unsaved) return;
    try { storage?.setItem(storageKey, JSON.stringify(Object.fromEntries(rows))); } catch { /* Optional storage. */ }
    unsaved = 0;
  }

  return {
    save,
    observe({ x, y, dx, dy, opponent, pickup, stock, fired }) {
      if (!opponent || (!dx && !dy && !fired)) return;
      const towardX = opponent.x - x;
      const towardY = opponent.y - y;
      const distance = Math.hypot(towardX, towardY);
      const length = Math.hypot(dx, dy);
      const dot = length && distance ? (dx * towardX + dy * towardY) / (length * distance) : 0;
      const pickupGap = pickup ? Math.hypot(pickup.x - x, pickup.y - y) : Infinity;
      const goingForPickup = pickup && pickupGap > 0 && pickupGap < 200 && stock < 3 && length &&
        (dx * (pickup.x - x) + dy * (pickup.y - y)) / (length * pickupGap) > .84;
      const action = goingForPickup ? "loot" : !length ? "hold" : dot > .46 ? "approach" : dot < -.46 ? "retreat" : "circle";
      const key = keyFor(distance, stock);
      const row = rows.get(key) ?? emptyRow();
      const retention = row.total >= 80 ? .97 : 1;
      row.counts = row.counts.map((count, i) => count * retention + Number(i === moves.indexOf(action)));
      row.shots = row.shots * retention + Number(fired);
      row.total = row.total * retention + 1;
      rows.set(key, row);
      unsaved++;
      if (unsaved >= 12) save();
    },
    choose(distance, stock, hasPickup) {
      const key = keyFor(distance, stock);
      const row = rows.get(key) ?? emptyRow();
      const weights = defaults[range(distance)].map((value, i) => value + row.counts[i] * .64);
      weights[4] = hasPickup ? weights[4] + (stock < 3 ? 5 : 0) : 0;
      let pick = random() * weights.reduce((sum, weight) => sum + weight, 0);
      const index = weights.findIndex(weight => (pick -= weight) < 0);
      const fireChance = Math.min(.82, .22 + .65 * row.shots / Math.max(6, row.total));
      return { move: moves[index], fire: random() < fireChance };
    },
  };
}

export function facing(dx, dy) {
  const angle = Math.atan2(dy, dx);
  return directions[(Math.round(angle / (Math.PI / 4)) + 8) % 8];
}

export function steadyFacing(current, dx, dy) {
  if (!dx && !dy) return current;
  const angle = Math.atan2(dy, dx) - directions.indexOf(current) * Math.PI / 4;
  return Math.cos(angle) >= Math.cos(Math.PI / 6) ? current : facing(dx, dy);
}

export function trackOpponent(fighter, current, live) {
  const distance = other => Math.hypot(other.x - fighter.x, other.y - fighter.y);
  let closest;
  for (const other of live) {
    if (other !== fighter && (!closest || distance(other) < distance(closest))) closest = other;
  }
  if (current && closest && live.includes(current) && distance(current) <= distance(closest) * 1.22 + 22) {
    return current;
  }
  return closest;
}

function unit(x, y) {
  const length = Math.hypot(x, y) || 1;
  return [x / length, y / length];
}

export function lineThreat(fighter, owner, x, y, vx, vy, radius, horizon) {
  const speed = Math.hypot(vx, vy);
  if (!speed) return;
  const dx = vx / speed;
  const dy = vy / speed;
  const ox = fighter.x - x;
  const oy = fighter.y - y;
  const time = (ox * dx + oy * dy) / speed;
  if (time < 0 || time > horizon || Math.abs(oy * dx - ox * dy) >= radius) return;
  return { owner, x, y, dx, dy, radius, time };
}

export function escapePoint(threat, fighter, field) {
  const normalX = -threat.dy;
  const normalY = threat.dx;
  const offset = (fighter.x - threat.x) * normalX + (fighter.y - threat.y) * normalY;
  let best;
  let distance = Infinity;
  for (const side of [-1, 1]) {
    const shift = side * threat.radius - offset;
    const x = fighter.x + normalX * shift;
    const y = fighter.y + normalY * shift;
    let low = -Infinity;
    let high = Infinity;
    for (const [origin, direction, min, max] of [
      [x, threat.dx, field.left, field.right],
      [y, threat.dy, field.top, field.bottom],
    ]) {
      if (Math.abs(direction) < 1e-8) {
        if (origin < min || origin > max) high = -Infinity;
        continue;
      }
      const a = (min - origin) / direction;
      const b = (max - origin) / direction;
      low = Math.max(low, Math.min(a, b));
      high = Math.min(high, Math.max(a, b));
    }
    if (high < low || high === -Infinity) continue;
    const along = Math.max(low, Math.min(high, 0));
    const length = Math.hypot(shift, along);
    if (length < distance) {
      distance = length;
      best = { x: x + along * threat.dx, y: y + along * threat.dy };
    }
  }
  return best;
}

export function createNpcEvasion(random = Math.random) {
  const exposures = new Map();
  let dash;
  let nextDashAt = 0;
  return (threats, fighter, field, now) => {
    const seen = new Set();
    for (const threat of threats) {
      const { owner, volley } = threat;
      const key = volley ?? owner;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!exposures.has(key)) {
        const preview = volley && exposures.get(owner);
        let state = preview && !preview.volley && now - preview.startedAt <= 340 ? preview : undefined;
        if (!state) {
          const roll = random();
          state = {
            startedAt: now,
            reactAt: now + 145 + roll * 110,
            hesitateUntil: roll < .25 ? now + 600 : 0,
          };
        }
        state.volley = volley;
        exposures.set(key, state);
      }
      exposures.get(key).seenAt = now;
    }
    for (const [key, state] of exposures) {
      if (!seen.has(key) && now - state.seenAt > (key === state.volley ? 7000 : 165)) exposures.delete(key);
    }

    if (dash && Math.hypot(dash.x - fighter.x, dash.y - fighter.y) < 2) dash = undefined;
    if (dash) return { type: "dash", point: dash };
    const threat = threats[0];
    if (!threat) return;
    const state = exposures.get(threat.volley ?? threat.owner);
    if (state.hesitateUntil > now) return { type: "hesitate" };
    if (state.hesitateUntil || state.served || now < state.reactAt) return;
    state.served = true;
    if (now < nextDashAt) return;
    dash = escapePoint(threat, fighter, field);
    if (dash) {
      nextDashAt = now + 950;
      return { type: "dash", point: dash };
    }
  };
}

export function planNpc(fighter, target, pickup, policy, width, height) {
  if (!target && !pickup) return { dx: 0, dy: 0, fire: false };
  const dx = (target?.x ?? pickup.x) - fighter.x;
  const dy = (target?.y ?? pickup.y) - fighter.y;
  const distance = Math.hypot(dx, dy);
  const stock = fighter.ammo.get(fighter.weapon?.id) ?? 0;
  const plan = policy.choose(distance, stock, Boolean(pickup));
  const [ux, uy] = unit(dx, dy);
  let movement = [0, 0];
  if (pickup && (!stock || plan.move === "loot")) {
    movement = unit(pickup.x - fighter.x, pickup.y - fighter.y);
  } else if (!stock || distance < 105 || plan.move === "retreat") {
    movement = [-ux, -uy];
  } else if (plan.move === "approach" || distance > 470) {
    movement = [ux, uy];
  } else if (plan.move === "circle") {
    const edge = (x, y) => Math.min(x, width - x, y, height - y);
    const turn = edge(fighter.x - uy * 78, fighter.y + ux * 78) >
      edge(fighter.x + uy * 78, fighter.y - ux * 78) ? 1 : -1;
    movement = [-uy * turn, ux * turn];
  }
  return { dx: movement[0], dy: movement[1], fire: Boolean(stock && target && plan.fire && distance < 430) };
}
