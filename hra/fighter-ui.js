import { addBotIcon } from "./player-names.js";
import { weapons } from "./weapons.js";

const canvas = document.querySelector("#game");
const overlays = document.querySelector("#fighter-overlays");
const scoreStrip = document.querySelector("#arena-scores");

function label(node, id, name) {
  node.textContent = name;
  node.title = name;
  if (!id.startsWith("AI")) return;
  addBotIcon(node);
}

export function createFighter(id, keys, speed, { local = !!keys, choose, name = id } = {}) {
  const marker = document.createElement("div");
  marker.className = "fighter-tag";
  marker.dataset.fighter = id;
  marker.hidden = true;
  label(marker, id, name);
  const pips = document.createElement("span");
  pips.className = "health-pips";
  pips.textContent = "•";
  marker.append(pips);
  const tip = document.createElement("div");
  tip.className = "weapon-tip";
  tip.hidden = true;
  overlays.append(marker, tip);
  const fighter = { id, name, keys, speed, marker, pips, tip, kos: 0, taken: 0,
    triggers: new Set(), fireQueue: [], x: 0, y: 0 };
  const halo = document.createElement("span");
  halo.className = "ko-halo";
  halo.hidden = true;
  overlays.append(halo);
  fighter.halo = sprite => {
    halo.hidden = !sprite || sprite.opacity >= .999;
    if (halo.hidden) return;
    halo.style.left = sprite.x + "px";
    halo.style.top = sprite.y - sprite.size * .45 + "px";
    halo.style.width = sprite.size * .35 + "px";
    halo.style.opacity = Math.min(1, sprite.opacity * 2);
  };
  fighter.updateCard = createCard(fighter, local, choose);
  return fighter;
}

function createCard(fighter, local, choose) {
  const card = document.createElement("div");
  card.className = "score-chip";
  card.dataset.fighter = fighter.id;
  card.innerHTML = `
    <strong></strong>
    <div class="loadout"></div>
    <div class="hit-stats">
      <span title="Zásahy soupeřů"><svg viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2"/>
        <circle cx="8" cy="8" r="3"/></svg><b></b></span>
      <span title="Obdržené zásahy"><svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M7 3C2-1 -2 5 2 9L7 14 6 9 8 7 6 6ZM9 3C14-1 18 5 14 9L9 14 8 10 11 7 8 5Z"/></svg><b></b></span>
    </div>`;
  label(card.querySelector("strong"), fighter.id, fighter.name);
  const [dealt, taken] = card.querySelectorAll("b");
  const loadout = card.querySelector(".loadout");
  scoreStrip.append(card);
  if (!local) {
    loadout.remove();
    return () => {
      if (dealt.textContent !== String(fighter.kos)) dealt.textContent = fighter.kos;
      if (taken.textContent !== String(fighter.taken)) taken.textContent = fighter.taken;
      card.classList.toggle("down", !fighter.hp);
    };
  }
  fighter.badge = document.createElement("span");
  fighter.badge.className = "personal-perk";
  fighter.badge.hidden = true;
  card.append(fighter.badge);
  const slots = weapons.map(weapon => {
    const slot = document.createElement("button");
    const icon = new Image();
    icon.src = weapon.image;
    icon.alt = weapon.label;
    const count = document.createElement("span");
    slot.append(icon, count);
    slot.hidden = true;
    slot.type = "button";
    slot.onclick = () => {
      if (fighter.hp && fighter.ammo.has(weapon.id)) {
        if (choose) choose(weapon);
        else fighter.weapon = weapon;
      }
      canvas.focus();
    };
    loadout.append(slot);
    return { slot, count, weapon };
  });
  let hp, kos, hitsTaken, equipped;
  return () => {
    if (hp === fighter.hp && kos === fighter.kos && hitsTaken === fighter.taken &&
        equipped === fighter.weapon && slots.every(item => item.stock === fighter.ammo.get(item.weapon.id))) return;
    hp = fighter.hp;
    kos = fighter.kos;
    hitsTaken = fighter.taken;
    equipped = fighter.weapon;
    card.classList.toggle("down", !fighter.hp);
    dealt.textContent = fighter.kos;
    taken.textContent = fighter.taken;
    loadout.classList.toggle("empty", !fighter.ammo.size);
    for (const item of slots) {
      const { slot, count, weapon } = item;
      item.stock = fighter.ammo.get(weapon.id);
      slot.hidden = !item.stock;
      if (slot.hidden) continue;
      count.textContent = item.stock;
      slot.classList.toggle("equipped", fighter.weapon === weapon);
      slot.title = weapon.label;
      slot.disabled = !fighter.hp;
      slot.setAttribute("aria-pressed", fighter.weapon === weapon);
    }
  };
}

export function setOverlay(fighter, sprite, aim, point, size) {
  fighter.marker.hidden = false;
  fighter.marker.style.left = `clamp(72px, ${sprite.x}px, 100% - 72px)`;
  fighter.marker.style.top = `${Math.max(20, sprite.y - size * .5)}px`;
  const paintedBubbleTip = fighter.weapon?.id === "bubble" && sprite.name.endsWith("-generated");
  fighter.tip.hidden = paintedBubbleTip || !fighter.weapon?.tip || !point || !aim;
  if (fighter.tip.hidden) return;
  fighter.tip.dataset.tip = fighter.weapon.tip;
  fighter.tip.style.left = `${point[0]}px`;
  fighter.tip.style.top = `${point[1]}px`;
  fighter.tip.style.setProperty("--tip-size", `${size}px`);
  fighter.tip.style.setProperty("--heading", `${Math.atan2(aim[1], aim[0])}rad`);
}

