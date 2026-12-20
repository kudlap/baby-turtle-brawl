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

const choiceTime = 350;
const choiceRounds = 2;
const modeTime = 30000;

function place(element, x, y) {
  element.style.left = `${x}px`;
  element.style.top = `${y}px`;
}

export function createArenaPerks(layer, pickupPositions, swapFighters) {
  const pickup = document.createElement("span");
  pickup.className = "perk-pickup";
  pickup.title = "Bonus · Odraz, průlet nebo výměna";
  pickup.innerHTML = `<svg viewBox="0 0 56 56" role="img" aria-label="Bonus">
    <defs>
      <linearGradient id="bonus-gold" x2=".35" y2="1">
        <stop stop-color="#fff5a6"/><stop offset=".52" stop-color="#ffd24a"/>
        <stop offset="1" stop-color="#ed8a24"/>
      </linearGradient>
    </defs>
    <path d="M25 7Q28 1 31 7L36 17 48 19Q54 20 50 25L41 34 43 46Q44 52 38 49L28 43 18 49Q12 52 13 46L15 34 6 25Q2 20 8 19L20 17Z" transform="translate(0 2)" fill="#b85d19" stroke="#653419" stroke-width="3"/>
    <path d="M25 7Q28 1 31 7L36 17 48 19Q54 20 50 25L41 34 43 46Q44 52 38 49L28 43 18 49Q12 52 13 46L15 34 6 25Q2 20 8 19L20 17Z" fill="url(#bonus-gold)" stroke="#703a17" stroke-width="2"/>
    <path d="M10 22L22 20 28 9" fill="none" stroke="#fffac6" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M22 24C22 16 35 16 35 24 35 29 28 28 28 32" fill="none" stroke="#472454" stroke-width="4.6" stroke-linecap="round"/>
    <circle cx="28" cy="38" r="2.6" fill="#472454"/>
    <path d="M44 3L46 8 51 10 46 12 44 17 42 12 37 10 42 8Z" fill="#fff9cd" stroke="#98561a"/>
  </svg>`;
  pickup.hidden = true;
  const notice = document.createElement("span");
  notice.className = "perk-mode";
  notice.hidden = true;
  const modeIcon = document.createElement("b");
  const remaining = document.createElement("span");
  notice.append(modeIcon, remaining);
  layer.append(pickup, notice);
  const indicators = new Map();
  let spot;
  let mode;
  let nextSpawn = Infinity;

  function reset(now) {
    spot = null;
    mode = null;
    nextSpawn = now + 2400;
    pickup.hidden = true;
    notice.hidden = true;
    layer.replaceChildren(pickup, notice);
    indicators.clear();
    flashes.clear();
  }

  function collect(fighter, fromX, fromY, now, size) {
    if (!fighter.keys || fighter.perkChoice || mode || !spot ||
        !firstContact(fromX, fromY, fighter.x, fighter.y, spot, size * .29)) return;
    fighter.perkChoice = { step: 0, shownAt: null };
    fighter.fireQueue.length = 0;
    fighter.triggers.clear();
    spot = null;
    pickup.hidden = true;
    nextSpawn = now + 6800;
  }

  function activate(fighter, effect, now) {
    fighter.perkChoice = null;
    if (mode && now < mode.until) return;
    if (effect.id === "swap") {
      swapFighters(fighter);
      return;
    }
    mode = { effect, until: now + modeTime };
    nextSpawn = mode.until + 650;
    showMode(effect);
  }

  function showMode(effect) {
    notice.dataset.mode = effect.id;
    notice.title = effect.label;
    drawIcon(modeIcon, effect);
    modeIcon.append(effect.label);
    remaining.textContent = "30 s";
    notice.hidden = false;
  }

  function select(fighter, now) {
    if (!fighter.perkChoice) return false;
    activate(fighter, effects[fighter.perkChoice.step % effects.length], now);
    return true;
  }

  function update(now, fighters, width, height, size, portal) {
    if (mode && now >= mode.until) {
      mode = null;
      notice.hidden = true;
    } else if (mode) {
      const time = `${Math.ceil((mode.until - now) / 1000)} s`;
      if (remaining.textContent !== time) remaining.textContent = time;
    }

    if (!mode && !spot && now >= nextSpawn) {
      const obstacles = [...fighters, ...pickupPositions()];
      if (portal) obstacles.push(portal);
      let minimumGap = 0;
      for (let i = 0; i < 16; i++) {
        const x = width * (.12 + Math.random() * .76);
        const y = height * (.20 + Math.random() * .63);
        const gap = Math.min(...obstacles.map(item => Math.hypot(x - item.x, y - item.y)));
        if (gap > minimumGap) {
          spot = { x, y };
          minimumGap = gap;
        }
      }
      if (spot) {
        place(pickup, spot.x, spot.y);
        pickup.hidden = false;
      }
    }

    for (const indicator of indicators.values()) indicator.hidden = true;
    for (const fighter of fighters) {
      const choice = fighter.perkChoice;
      if (!choice) continue;
      choice.shownAt ??= now;
      if (now - choice.shownAt >= choiceTime) {
        choice.step++;
        choice.shownAt = now;
        if (choice.step === effects.length * choiceRounds) {
          activate(fighter, effects[Math.floor(Math.random() * effects.length)], now);
          continue;
        }
      }
      const selected = effects[choice.step % effects.length];
      const above = fighter.y - size * .57;
      const underHud = fighter.x < 185 || Math.abs(fighter.x - width / 2) < 140;
      showChoice(fighter.id, selected, fighter.x, above < (underHud ? 78 : 32) ? fighter.y + size * .58 : above);
    }
  }

  function showChoice(id, selected, x, y) {
    let indicator = indicators.get(id);
    if (!indicator) {
      indicator = document.createElement("div");
      indicator.className = "perk-indicator";
      for (const effect of effects) {
        const icon = document.createElement("span");
        icon.className = `perk-icon ${effect.id}`;
        drawIcon(icon, effect);
        indicator.append(icon);
      }
      indicator.append(document.createElement("b"));
      indicators.set(id, indicator);
      layer.append(indicator);
    }
    const label = indicator.lastElementChild;
    if (label.textContent !== selected.label) label.textContent = selected.label;
    place(indicator, x, y);
    for (let i = 0; i < effects.length; i++) {
      const icon = indicator.children[i];
      icon.classList.toggle("active", effects[i] === selected);
    }
    indicator.hidden = false;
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

  function shotMode(now) {
    if (mode && now < mode.until) return mode.effect.id;
  }

  function snapshot() {
    const choices = [];
    for (const [id, node] of indicators) {
      if (!node.hidden) choices.push([id, [...node.children].indexOf(node.querySelector(".active")),
        parseFloat(node.style.left), parseFloat(node.style.top)]);
    }
    return [spot, mode?.effect.id, remaining.textContent, choices, [...flashes.values()]];
  }
  let lastFlash = 0;
  function restore([star, modeId, time, choices, events]) {
    pickup.hidden = !star;
    if (star) place(pickup, star.x, star.y);
    const effect = effects.find(item => item.id === modeId);
    if (!effect) notice.hidden = true;
    else {
      if (notice.hidden || notice.dataset.mode !== modeId) showMode(effect);
      if (remaining.textContent !== time) remaining.textContent = time;
    }
    for (const node of indicators.values()) node.hidden = true;
    for (const [id, index, x, y] of choices) showChoice(id, effects[index], x, y);
    for (const [id, x, y, success] of events) {
      if (id > lastFlash) flash({ x, y }, success);
      lastFlash = Math.max(lastFlash, id);
    }
  }

  return { snapshot, restore, reset, collect, select, update, flash, shotMode, pickupPositions: () => spot ? [spot] : [] };
}
