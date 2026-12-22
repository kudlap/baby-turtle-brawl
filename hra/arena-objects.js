import { weapons } from "./weapons.js";
export const pickupGap = 125;
const respawnDelay = 5000;
const duplicateChance = .10;

export function choosePickup(owned, roll = Math.random()) {
  const duplicates = weapons.filter(weapon => owned.has(weapon.id));
  const available = weapons.filter(weapon => !owned.has(weapon.id));
  const duplicateShare = duplicates.length * duplicateChance;
  if (roll < duplicateShare) return duplicates[Math.floor(roll / duplicateChance)];
  if (!available.length) return;
  return available[Math.floor((roll - duplicateShare) / (1 - duplicateShare) * available.length)];
}

export function firstContact(x, y, nextX, nextY, object, radius) {
  const dx = nextX - x;
  const dy = nextY - y;
  const ox = x - object.x;
  const oy = y - object.y;
  const c = ox * ox + oy * oy - radius * radius;
  if (c <= 0) return { x, y, t: 0 };
  const a = dx * dx + dy * dy;
  const b = ox * dx + oy * dy;
  const discriminant = b * b - a * c;
  if (!a || discriminant < 0) return;
  const t = (-b - Math.sqrt(discriminant)) / a;
  if (t >= 0 && t <= 1) return { x: x + t * dx, y: y + t * dy, t };
}

function place(element, x, y) {
  element.style.left = `${x}px`;
  element.style.top = `${y}px`;
}

export function createArenaObjects(layer, hud) {
  const slots = [];
  let width = 0;
  let height = 0;
  let travelMargin = 0;

  function point(u, v) {
    const padX = Math.min(width / 2, Math.max(42, travelMargin));
    const bottom = Math.max(height / 2, height - Math.max(42, travelMargin));
    const top = Math.min(bottom, Math.max(travelMargin, hud.offsetTop + hud.offsetHeight + 42));
    return { x: padX + (width - 2 * padX) * u, y: top + (bottom - top) * v };
  }

  function spawn(slot, fighters, weapon, portal, bonuses) {
    let bestRoom = -Infinity;
    const occupied = slots.filter(other => other !== slot && other.element);
    const pickups = [...occupied, ...bonuses];
    function consider(u, v) {
      const candidate = point(u, v);
      if (pickups.some(other => Math.hypot(candidate.x - other.x, candidate.y - other.y) < pickupGap)) return;
      const room = Math.min(
        portal ? Math.hypot(candidate.x - portal.x, candidate.y - portal.y) - 100 : Infinity,
        ...fighters.map(fighter => Math.hypot(candidate.x - fighter.x, candidate.y - fighter.y) - 74),
      );
      if (room > bestRoom) {
        Object.assign(slot, { u, v, ...candidate });
        bestRoom = room;
      }
    }
    for (let attempt = 0; attempt < 24 && bestRoom < 0; attempt++) {
      consider(Math.random(), Math.random());
    }
    if (bestRoom < 0) {
      for (const u of [.1, .5, .9]) {
        for (const v of [.1, .5, .9]) consider(u, v);
      }
    }
    if (bestRoom > -Infinity) show(slot, weapon);
  }

  function show(slot, weapon) {
    slot.weapon = weapon;
    const element = document.createElement("div");
    const image = new Image();
    element.className = "pickup";
    element.dataset.weapon = slot.weapon.id;
    image.src = slot.weapon.image;
    image.alt = "";
    element.append(image);
    place(element, slot.x, slot.y);
    layer.append(element);
    slot.element = element;
  }

  return {
    resize(nextWidth, nextHeight, margin) {
      width = nextWidth;
      height = nextHeight;
      travelMargin = margin;
      for (const slot of slots) {
        if (!slot.element) continue;
        Object.assign(slot, point(slot.u, slot.v));
        place(slot.element, slot.x, slot.y);
      }
    },
    reset() {
      layer.replaceChildren();
      slots.length = 0;
      const count = 1 + Math.floor(Math.random() * 3);
      for (let index = 0; index < count; index++) slots.push({ readyAt: 0 });
    },
    update(now, fighters, portal, bonusPositions = () => []) {
      const ready = slots.filter(slot => !slot.element && now >= slot.readyAt);
      if (!ready.length) return;
      const bonuses = bonusPositions();
      const owned = new Set(fighters.flatMap(fighter => [...fighter.ammo.keys()]));
      for (const slot of ready) {
        const weapon = choosePickup(owned);
        if (weapon) {
          spawn(slot, fighters, weapon, portal, bonuses);
          if (!slot.element) slot.readyAt = now + 250;
        }
        else slot.readyAt = now + respawnDelay;
      }
    },
    collect(x, y, nextX, nextY, radius, now, accept) {
      for (const slot of slots) {
        if (!slot.element || !firstContact(x, y, nextX, nextY, slot, radius)) continue;
        if (!accept(slot.weapon)) continue;
        slot.element.remove();
        slot.element = null;
        slot.readyAt = now + respawnDelay;
      }
    },
    snapshot: () => slots.map(slot => slot.element ? [slot.weapon.id, slot.x, slot.y] : null),
    restore(items) {
      items.forEach((item, i) => {
        const slot = slots[i] ??= {};
        if (item && slot.element && slot.weapon.id === item[0] && slot.x === item[1] && slot.y === item[2]) return;
        slot.element?.remove();
        slot.element = null;
        if (!item) return;
        const weapon = weapons.find(w => w.id === item[0]);
        if (weapon) show(Object.assign(slot, { x: item[1], y: item[2] }), weapon);
      });
    },
    pickupPositions() {
      return slots.filter(slot => slot.element).map(({ x, y }) => ({ x, y }));
    },
    nearestPickup(fighter, accepts) {
      let nearest;
      let distance = Infinity;
      for (const slot of slots) {
        if (!slot.element || !accepts(slot.weapon)) continue;
        const gap = Math.hypot(slot.x - fighter.x, slot.y - fighter.y);
        if (gap < distance) {
          nearest = slot;
          distance = gap;
        }
      }
      return nearest;
    },
  };
}
