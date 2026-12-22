import { firstContact, pickupGap } from "./arena-objects.js";

import { clumps } from "./arena-wallpaper.js";

// All copies share one fighter. At a corner both axes can cross at once.
export function edgeCopies(items, item, radius, width, height) {
  const dx = item.x < radius ? width : item.x > width - radius ? -width : 0;
  const dy = item.y < radius ? height : item.y > height - radius ? -height : 0;
  if (dx) items.push({ ...item, x: item.x + dx });
  if (dy) items.push({ ...item, y: item.y + dy });
  if (dx && dy) items.push({ ...item, x: item.x + dx, y: item.y + dy });
}

export function showEdges(sprites, width, height) {
  sprites.forEach(sprite => {
    if (sprite.split) edgeCopies(sprites, sprite, sprite.size / 2, width, height);
  });
}

const gates = '<path d="M1 3Q3 2 5 3V21Q3 22 1 21ZM27 3Q29 2 31 3V21Q29 22 27 21Z"/>';
const effects = [
  { id: "mirror", label: "Odraz", icon: `
    <path d="M1 3Q4 2 7 3L14 12 21 5 18 3 30 1 28 13 25 10 16 19H12Z"/>
    <path d="M3 20Q15 19 28 20V23H3Z"/>
    <path class="light" d="M5 4L11 12M23 4L28 3"/>` },
  { id: "wrap", label: "Průlet", icon: `
    ${gates}
    <path d="M5 9H15V4Q21 7 26 12Q21 17 15 20V15H5Z"/>
    <path class="light" d="M7 10.5H16.5V7L21 10"/>` },
  { id: "swap", label: "Výměna", icon: `
    <path d="M2 5Q11 4 19 5V1L31 8 19 15V11H2Z"/>
    <path d="M30 19Q21 20 13 19V23L1 16 13 9V13H30Z"/>
    <path class="light" d="M4 6.5H20V4L24 6.5M5 16L11 12.5M15 14.5H28"/>` },
  { id: "pass", label: "Průchod", icon: `
    ${gates}
    <path d="M6 16C6 1 26 1 26 16Q16 22 6 16Z"/>
    <path d="M6 15Q16 19 26 15V18Q16 23 6 18Z" fill="#ffedbd"/>
    <path d="M11 7L13 10H19L21 7M13 10L11 16M19 10L21 16" fill="none" stroke-width="1.25"/>
    <path class="light" d="M13 7.5Q16 6 18 7"/>` },
];

function drawIcon(element, effect) {
  element.innerHTML = `<svg viewBox="0 0 32 24" fill="var(--shine, white)" stroke="currentColor" stroke-width="1.65"
    stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${effect.icon}</svg>`;
  element.title = effect.label;
}

function place(element, x, y) {
  element.style.left = `${x}px`;
  element.style.top = `${y}px`;
}

export function createArenaPerks(layer, pickupPositionsForWeapons, swapFighters) {
  // Keep the four network indices stable. Only two pickups can be on the ground.
  const openings = [];
  const slots = effects.map(effect => {
    const node = document.createElement("span");
    node.className = "perk-pickup";
    node.dataset.mode = effect.id;
    drawIcon(node, effect);
    node.hidden = true;
    layer.append(node);
    return { effect, node };
  });
  const active = new Map();
  const pickupPositions = () => slots.flatMap(slot => slot.point ? [slot.point] : []);

  function move(slot, point) {
    slot.point = point;
    slot.node.hidden = !point;
    if (point) place(slot.node, point.x, point.y);
  }

  function reset(now) {
    active.clear();
    openings.length = 0;
    openings.push(now + 1200, now + 1200);
    layer.replaceChildren(...slots.map(s => s.node));
    flashes.clear();
    lastFlash = 0;
    for (const slot of slots) {
      move(slot, null);
      slot.previous = null;
      slot.lastTaken = -Infinity;
    }
  }

  function collect(fighter, fromX, fromY, now, size) {
    if (!fighter.keys) return;
    for (const slot of slots) {
      if (!slot.point || !firstContact(fromX, fromY, fighter.x, fighter.y, slot.point, size * .29)) continue;
      active.set(fighter, { id: slot.effect.id, until: now + 20000, swapAt: now });
      slot.previous = slot.point;
      move(slot, null);
      slot.lastTaken = now;
      openings.push(now + 6800);
      break;
    }
  }

  function trySwap(fighter, now) {
    const perk = active.get(fighter);
    if (perk?.id !== "swap" || now >= perk.until || now < perk.swapAt || !swapFighters(fighter)) return false;
    perk.swapAt = now + 5000;
    fighter.dashReadyAt = now + 900;
    return true;
  }

  function shotMode(fighter, now) {
    const perk = active.get(fighter);
    if (perk && now < perk.until && (perk.id === "mirror" || perk.id === "wrap")) return perk.id;
  }

  function canPass(fighter, now) {
    const perk = active.get(fighter);
    return perk?.id === "pass" && now < perk.until;
  }

  function show(fighter, status) {
    const node = fighter.badge;
    if (!node) return;
    const effect = effects.find(item => item.id === status?.[0]);
    node.hidden = !effect;
    if (!effect) return;
    if (node.dataset.mode !== effect.id) {
      node.dataset.mode = effect.id;
      drawIcon(node, effect);
      node.append(document.createElement("span"));
    }
    node.classList.toggle("recharging", effect.id === "swap" && status[2] > 0);
    const text = status[1] + " s";
    if (node.lastChild.textContent !== text) node.lastChild.textContent = text;
  }

  function update(now, fighters, width, height, portal) {
    for (const f of fighters) {
      const perk = active.get(f);
      if (perk && now >= perk.until) active.delete(f);
      f.perkStatus = active.has(f) ? [perk.id, Math.ceil((perk.until - now) / 1000),
        Math.max(0, Math.ceil((perk.swapAt - now) / 1000))] : null;
      show(f, f.perkStatus);
    }
    while (openings.length && now >= openings[0]) {
      const available = slots.filter(slot => !slot.point);
      if (slots.length - available.length >= 2) break;
      const oldest = Math.min(...available.map(slot => slot.lastTaken));
      const pool = available.filter(slot => slot.lastTaken === oldest);
      const slot = pool[Math.floor(Math.random() * pool.length)];
      const pickups = [...pickupPositions(), ...pickupPositionsForWeapons()];
      const obstacles = [...fighters];
      if (portal) obstacles.push(portal);
      if (slot.previous) obstacles.push(slot.previous);
      const margin = Math.min(74, width * .24, height * .315);
      let best = -1, point;
      const start = Math.floor(Math.random() * clumps.length);
      for (let i = 0; i < clumps.length * 3; i++) {
        const [u, v, scale] = clumps[(start + i) % clumps.length];
        const side = Math.random() < .5 ? -1 : 1;
        const tucked = Math.random() < .75;
        const offset = tucked ? 3 + Math.random() * 20 : 39 + Math.random() * 15;
        const x = Math.max(margin, Math.min(width - margin, u * width + side * scale * offset));
        const y = Math.max(margin, Math.min(height - margin, v * height - scale * (tucked ? 5 + Math.random() * 6 : 8 + Math.random() * 20)));
        if (pickups.some(o => Math.hypot(x - o.x, y - o.y) < pickupGap)) continue;
        const gap = Math.min(...obstacles.map(o => Math.hypot(x - o.x, y - o.y)));
        if (gap > best) { point = { x, y }; best = gap; }
        if (best >= pickupGap) break;
      }
      if (!point) {
        openings[0] = now + 250;
        break;
      }
      openings.shift();
      move(slot, point);
    }
  }

  let flashId = 0;
  const flashes = new Map();
  function flash(fighter, successful) {
    const id = ++flashId;
    flashes.set(id, [id, fighter.x, fighter.y, successful]);
    const effect = document.createElement("span");
    effect.className = "perk-swap-flash";
    if (successful) drawIcon(effect, effects[2]);
    else effect.textContent = "×";
    place(effect, fighter.x, fighter.y);
    effect.addEventListener("animationend", () => { flashes.delete(id); effect.remove(); }, { once: true });
    layer.append(effect);
  }

  function snapshot() {
    return [slots.map(s => s.point ? [s.point.x, s.point.y] : null), [...flashes.values()]];
  }
  let lastFlash = 0;
  function restore([positions, events]) {
    slots.forEach((slot, i) => {
      const p = positions[i];
      if (p?.[0] !== slot.point?.x || p?.[1] !== slot.point?.y)
        move(slot, p ? {x: p[0], y: p[1]} : null);
    });
    for (const [id, x, y, success] of events) {
      if (id > lastFlash) flash({ x, y }, success);
      lastFlash = Math.max(lastFlash, id);
    }
  }
  return { snapshot, restore, reset, collect, trySwap, update, show, flash, shotMode, canPass, pickupPositions };
}
