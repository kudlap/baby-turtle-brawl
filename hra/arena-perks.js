import { firstContact } from "./arena-objects.js";

const effects = [
  { id: "mirror", label: "Odraz", icon: `
    <path d="M3 21H29M5 5L16 18 27 5M19 6L27 5 28 13"/>
    <circle cx="16" cy="18" r="2" fill="currentColor"/>` },
  { id: "wrap", label: "Průlet", icon: `
    <path d="M7 3H3V21H7M25 3H29V21H25" opacity=".8"/>
    <path d="M1 12H13M9 8L13 12 9 16M19 12H31M27 8L31 12 27 16"/>` },
  { id: "swap", label: "Výměna", icon: `
    <circle cx="5" cy="12" r="3"/><circle cx="27" cy="12" r="3"/>
    <path d="M9 6H23L19 2M23 18H9L13 22"/>` },
];

function drawIcon(element, effect) {
  element.innerHTML = `<svg viewBox="0 0 32 24" fill="none" stroke="currentColor" stroke-width="2.4"
    stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${effect.icon}</svg>`;
  element.title = effect.label;
}

function place(element, x, y) {
  element.style.left = `${x}px`;
  element.style.top = `${y}px`;
}

export function createArenaPerks(layer, pickupPositionsForWeapons, swapFighters) {
  const slots = effects.map(effect => {
    const node = document.createElement("span");
    node.className = "perk-pickup";
    node.dataset.mode = effect.id;
    drawIcon(node, effect);
    node.hidden = true;
    layer.append(node);
    return { effect, node, ready: Infinity };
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
    layer.replaceChildren(...slots.map(s => s.node));
    flashes.clear();
    lastFlash = 0;
    for (const slot of slots) {
      move(slot, null);
      slot.ready = now + 1200;
    }
  }

  function collect(fighter, fromX, fromY, now, size) {
    if (!fighter.keys || active.get(fighter)?.until > now) return;
    for (const slot of slots) {
      if (!slot.point || !firstContact(fromX, fromY, fighter.x, fighter.y, slot.point, size * .29)) continue;
      active.set(fighter, { id: slot.effect.id, until: now + 30000, swapAt: now });
      move(slot, null);
      slot.ready = now + 6800;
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
    if (perk && now < perk.until && perk.id !== "swap") return perk.id;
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
    const label = effect.id === "swap" ? (status[2] ? "Výměna za " + status[2] + " s" : "Výměna úskokem") : effect.label;
    const text = label + " · " + status[1] + " s";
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
    for (const slot of slots) {
      if (slot.point || now < slot.ready) continue;
      const obstacles = [...fighters, ...pickupPositions(), ...pickupPositionsForWeapons()];
      if (portal) obstacles.push(portal);
      let best = -1, point;
      for (let i = 0; i < 32; i++) {
        const x = width * (.09 + Math.random() * .82);
        const y = height * (.18 + Math.random() * .61);
        const gap = Math.min(...obstacles.map(o => Math.hypot(x - o.x, y - o.y)));
        if (gap > best) { point = { x, y }; best = gap; }
      }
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
  return { snapshot, restore, reset, collect, trySwap, update, show, flash, shotMode, pickupPositions };
}
