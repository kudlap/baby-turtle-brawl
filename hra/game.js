import { simulationClock, stepMs, interpolateActor } from "./timing.js";
import { distinctNames } from "./player-names.js";
import { createFighter, setOverlay } from "./fighter-ui.js";
import { createLan } from "./lan-host.js";
import { initMenuKeys } from "./menu-keys.js";
import { createRenderer } from "./webgpu-renderer.js";
import { aimVector, createPistolShots, muzzlePoint } from "./pistol-shots.js";
import { createArenaObjects, firstContact } from "./arena-objects.js";
import { weapons } from "./weapons.js";
import { createArenaWallpaper } from "./arena-wallpaper.js";
import { createArenaPortal } from "./arena-portal.js";
import { createArenaPerks, edgeCopies, showEdges } from "./arena-perks.js";
import { isPauseShortcut, controls, bindMouse, compass as directions, aimDirection, assignedPad, createMatchSetup, maxBots, maxHumans, padPressed, readGamepads } from "./match-setup.js";
import {
  createNpcEvasion, createNpcPolicy, facing, lineThreat, planNpc, steadyFacing, trackOpponent,
} from "./arena-npc.js";

const canvas = document.querySelector("#game");
const status = document.querySelector("#status");
const menu = document.querySelector("#menu");
const arena = document.querySelector("#arena");
const world = document.querySelector("#arena-world");
const arenaHud = document.querySelector(".arena-hud");
const arenaObjects = createArenaObjects(document.querySelector("#weapon-pickups"), arenaHud);
const perks = createArenaPerks(document.querySelector("#arena-perks"), arenaObjects.pickupPositions, swapFighters);
const wallpaper = createArenaWallpaper(document.querySelectorAll(".arena-depth"));
const portal = createArenaPortal(document.querySelector("#arena-portal"), arenaHud, () => [...arenaObjects.pickupPositions(), ...perks.pickupPositions()]);
const overlays = document.querySelector("#fighter-overlays");
const startButton = document.querySelector("#start-game");
const returnButton = document.querySelector("#return-menu");
const fullscreenButton = document.querySelector("#arena-fullscreen");
const scoreStrip = document.querySelector("#arena-scores");
const health = 1;
const gaitLength = 960;
const gaitRate = 1.35;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const respawnDelay = 1050;
const shotBuffer = 800;
const dashSpeed = 435;
const starts = [[.24, .60], [.76, .60], [.50, .26], [.50, .79], [.18, .28], [.82, .28], [.13, .80], [.87, .80]];
function moveFacing(dx, dy) {
  if (controls.action) return facing(dx, dy);
  return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? "w" : "e") : (dy < 0 ? "n" : "s");
}

let fighters = [], humans = [], bots = [];
const movementOwners = new Map();
const presses = new Map();
let storage;
try { storage = window.localStorage; } catch { /* Optional local learning persistence. */ }
const policy = createNpcPolicy(storage);
const setup = createMatchSetup(storage);
initMenuKeys();

let width = 0;
let height = 0;
let size = 0;
let playing = false;
let stopped = false;
let simulationTime = 0;
let roundPending = false;
let nextObservation = 0;

const pause = document.querySelector("#pause");
let pausedAt = null;
let pausedDuration = 0;

function gameTime(timestamp = performance.now()) {
  return (pausedAt ?? timestamp) - pausedDuration;
}

function setPaused(value) {
  if (!playing || value === (pausedAt !== null)) return;
  if (value) {
    pausedAt = performance.now();
    lan.pause(true);
    clearInput();
    world.classList.add("paused");

    pause.showModal();
  } else {
    pausedDuration += performance.now() - pausedAt;
    pausedAt = null;
    lan.pause(false);
    world.classList.remove("paused");
    document.querySelector("#input-settings").close();
    pause.close();

    const local = setup.match().players;
    movementOwners.clear();
    presses.clear();
    humans.forEach((fighter, i) => {
      if (local[i] && !fighter.pad && !fighter.remote) fighter.keys = local[i].keys;
      bindMovement(fighter);
    });
    canvas.focus();
  }
}

document.querySelector("#pause-game").onclick = () => setPaused(true);
document.querySelector("#resume-game").onclick = () => setPaused(false);
pause.addEventListener("cancel", event => {
  event.preventDefault();
  setPaused(false);
});

function showMenu() {
  setPaused(false);
  playing = false;
  lan.stop();
  portal.reset();
  clearInput();
  policy.save();
  arena.hidden = true;
  menu.hidden = false;

  document.body.classList.remove("in-match");
  const exit = document.fullscreenElement && document.exitFullscreen();
  exit?.catch(() => {});
  document.querySelector("#local-game").focus();
}

function clearInput() {
  for (const events of presses.values()) events.length = 0;
  for (const fighter of fighters) {
    fighter.fireQueue.length = 0;
    fighter.triggers.clear();
    fighter.dashRequested = false;
    fighter.padDirection = null;
    fighter.mask = 0;
    fighter.pointer = fighter.aimDirection = null;
    fighter.mouseDown = false;
    if (pausedAt === null) fighter.dash = null;
  }
}

function bindMovement(fighter) {
  const keys = fighter.keys;
  for (const key of [...keys.up, ...keys.down, ...keys.left, ...keys.right]) {
    movementOwners.set(key, fighter);
    presses.set(key, []);
  }
}

function setupFighters({ players, botNames }) {
  overlays.replaceChildren();
  scoreStrip.replaceChildren();
  movementOwners.clear();
  presses.clear();
  humans = players.map((profile, index) => {
    const id = `P${index + 1}`;
    const keys = profile.device === "pad" ? {
      up: directions.filter(d => d.includes("n")).map(d => `${id}:${d}`),
      down: directions.filter(d => d.includes("s")).map(d => `${id}:${d}`),
      left: directions.filter(d => d.includes("w")).map(d => `${id}:${d}`),
      right: directions.filter(d => d.includes("e")).map(d => `${id}:${d}`),
      fire: [], dodge: [], cycle: [],
    } : profile.keys;
    const fighter = createFighter(id, keys, 220, { local: profile.device !== "remote", name: profile.name });
    if (profile.device === "pad") fighter.pad = profile;
    if (profile.device === "remote") fighter.remote = profile.remote;
    bindMovement(fighter);
    return fighter;
  });
  bots = botNames.map((name, index) => createFighter(`AI${index + 1}`, null, 95, { name }));
  fighters = [...humans, ...bots];
}

function requestFullscreen() {
  document.documentElement.requestFullscreen?.().catch(() => canvas.focus());
}

const lan = createLan(startMatch, remoteInput, setPaused, () => {
  if (playing) {
    setPaused(true);
    document.querySelector("#lan-lost").hidden = false;
  }
});

function remoteInput(id, mask, point = null) {
  const fighter = humans.find(f => f.remote === id);
  if (!playing || !fighter || pause.open) return;
  if (typeof mask === "string") {
    const weapon = weapons.find(item => item.id === mask);
    if (weapon && fighter.hp && fighter.ammo.has(weapon.id)) fighter.weapon = weapon;
    return;
  }
  fighter.pointer = controls.action ? point : null;
  fighter.aimDirection = controls.action ? directions[(mask >> 7) - 1] : null;
  mask &= 127;
  if (fighter.mask === mask) return;
  const pressed = mask & ~fighter.mask;
  const released = fighter.mask & ~mask;
  fighter.mask = mask;
  const now = gameTime();
  for (const [i, action] of ["up", "left", "down", "right"].entries()) {
    const key = fighter.keys[action][0];
    if (pressed & (1 << i)) movePress(key, now, fighter);
    if (released & (1 << i)) releaseMove(key, now);
  }
  if (pressed & 16) pressTrigger(fighter, id);
  if (released & 16) fighter.triggers.delete(id);
  if (pressed & 32 && fighter.hp && !portal.contains(fighter)) fighter.dashRequested = true;
  if (pressed & 64) switchWeapon(fighter);

}

startButton.addEventListener("click", () => startMatch([]));
function startMatch(guests, names, botNames) {
  document.querySelector("#lan-lost").hidden = true;
  document.querySelector("#match").close();
  const match = setup.match();
  for (const remote of guests) {
    const keys = { fire: [], cycle: [], dodge: [] };
    for (const action of ["up", "left", "down", "right"]) keys[action] = [remote + action];
    match.players.push({ device: "remote", remote, keys });
  }
  if (names) match.players.forEach((profile, i) => { profile.name = names[i]; });
  match.botNames = botNames ?? distinctNames(Array(match.bots).fill(""), match.players.map(p => p.name));
  setupFighters(match);
  clearInput();
  playing = true;
  roundPending = true;
  arenaObjects.reset();
  wallpaper.randomize();
  menu.hidden = true;
  arena.hidden = false;
  document.body.classList.add("in-match");
  syncFullscreen();
  requestFullscreen();
  canvas.focus();
}
returnButton.addEventListener("click", showMenu);
fullscreenButton.addEventListener("click", requestFullscreen);

function syncFullscreen() {
  fullscreenButton.hidden = !document.fullscreenEnabled || Boolean(document.fullscreenElement);
  if (playing && !pause.open) canvas.focus();
}
document.addEventListener("fullscreenchange", syncFullscreen);

function movePress(key, start, fighter, fresh = true) {
  fighter.horizontalLast = fighter.keys.left.includes(key) || fighter.keys.right.includes(key);
  const events = presses.get(key);
  if (portal.contains(fighter)) {
    const { up, down, left, right } = fighter.keys;
    const dx = Number(right.includes(key)) - Number(left.includes(key));
    const dy = Number(down.includes(key)) - Number(up.includes(key));
    if (portal.select(fighter, start, moveFacing(dx, dy), fresh, fighters)) {
      for (const [code, owner] of movementOwners) {
        if (owner === fighter) presses.get(code).length = 0;
      }
    }
  }
  const last = events.at(-1);
  if (last) last.end = Math.min(last.end, start);
  events.push({ start, end: Infinity });
}

function swapFighters(fighter) {
  const targets = fighters.filter(other => other !== fighter && other.hp && other.weapon && !portal.contains(other));
  const target = targets[Math.floor(Math.random() * targets.length)];
  if (!target) {
    perks.flash(fighter, false);
    return false;
  }
  const { x, y } = fighter;
  Object.assign(fighter, { x: target.x, y: target.y });
  Object.assign(target, { x, y });
  for (const actor of [fighter, target]) {
    Object.assign(actor, { vx: 0, vy: 0, dash: null, dashRequested: false, lastSprite: null });
    perks.flash(actor, true);
  }
  return true;
}

function releaseMove(key, now) {
  const press = presses.get(key)?.at(-1);
  if (press?.end === Infinity) press.end = Math.max(now, press.start + 1000 / 60);
}

function switchWeapon(fighter) {
  if (!fighter.hp) return;
  const origin = weapons.indexOf(fighter.weapon);
  for (let offset = 1; offset <= weapons.length; offset++) {
    const weapon = weapons[(origin + offset) % weapons.length];
    if (fighter.ammo.has(weapon.id)) {
      fighter.weapon = weapon;
      return;
    }
  }
  fighter.weapon = null;
}

window.addEventListener("keydown", event => {
  if (event.defaultPrevented || !playing || event.altKey || event.ctrlKey || event.metaKey) return;
  if (isPauseShortcut(event)) {
    event.preventDefault();
    if (!event.repeat) setPaused(!pause.open);
    return;
  }
  if (pause.open) return;
  const events = presses.get(event.code);
  if (events) {
    event.preventDefault();
    if (!event.repeat) movePress(event.code, gameTime(), movementOwners.get(event.code));
  }
  if (event.repeat) return;
  for (const fighter of humans) {
    if (fighter.pad) continue;
    const alternateZ = event.key.toLowerCase() === "z" && fighter.keys.fire.includes("KeyZ") &&
      !humans.some(other => !other.pad && Object.values(other.keys).some(keys => keys.includes(event.code)));
    const fireKey = fighter.keys.fire.includes(event.code) || alternateZ;
    if (fireKey) {
      if (event.code === "Space" && event.target instanceof HTMLButtonElement &&
          !events && ![...presses.values()].some(list => list.at(-1)?.end === Infinity)) continue;
      event.preventDefault();
      pressTrigger(fighter, event.code);
    }
    if (fighter.keys.dodge.includes(event.code) && fighter.hp && !portal.contains(fighter)) {
      fighter.dashRequested = true;
      event.preventDefault();
    }
    if (fighter.keys.cycle.includes(event.code)) {
      event.preventDefault();
      switchWeapon(fighter);
    }
  }
});

window.addEventListener("keyup", event => {
  releaseMove(event.code, gameTime());
  for (const fighter of humans) fighter.triggers.delete(event.code);
});
const mousePlayer = () => humans.find(f => !f.pad && !f.remote);
bindMouse(
  () => controls.action && playing && !pause.open && mousePlayer(),
  point => { mousePlayer().pointer = point; },
  down => {
    const fighter = mousePlayer();
    fighter.mouseDown = down;
    if (down) pressTrigger(fighter, "mouse");
    else fighter.triggers.delete("mouse");
  },
  () => {
    const f = mousePlayer();
    if (f.hp && !portal.contains(f)) f.dashRequested = true;
  },
  () => switchWeapon(mousePlayer()),
);
window.addEventListener("blur", clearInput);
document.addEventListener("visibilitychange", () => {
  clearInput();
  if (document.hidden) policy.save();
});
window.addEventListener("pagehide", policy.save);

function pollSetup() {
  if ((!playing || pause.open) && !document.hidden) setup.poll(readGamepads());
  requestAnimationFrame(pollSetup);
}
requestAnimationFrame(pollSetup);

function advancePads(now) {
  if (!humans.some(fighter => fighter.pad)) return;
  const pads = readGamepads();
  for (const fighter of humans) {
    if (!fighter.pad) continue;
    const pad = assignedPad(fighter.pad, pads);
    const [x = 0, y = 0, rx = 0, ry = 0] = pad?.axes ?? [];
    fighter.aimDirection = controls.action && aimDirection(rx, ry, .45);
    const digitalX = Number(padPressed(pad, 15)) - Number(padPressed(pad, 14));
    const digitalY = Number(padPressed(pad, 13)) - Number(padPressed(pad, 12));
    const direction = digitalX || digitalY ? moveFacing(digitalX, digitalY) :
      Math.hypot(x, y) >= (fighter.padDirection ? .32 : .47) ? moveFacing(x, y) : null;
    if (direction !== fighter.padDirection) {
      if (fighter.padDirection) releaseMove(`${fighter.id}:${fighter.padDirection}`, now);
      if (direction) movePress(`${fighter.id}:${direction}`, now, fighter, !fighter.padDirection);
      fighter.padDirection = direction;
    }
    const fire = padPressed(pad, fighter.pad.buttons.fire);
    const dodge = padPressed(pad, fighter.pad.buttons.dodge);
    const cycle = padPressed(pad, fighter.pad.buttons.cycle);
    if (fire && !fighter.padFire) pressTrigger(fighter, "gamepad-fire", now);
    if (!fire) fighter.triggers.delete("gamepad-fire");
    if (dodge && !fighter.padDodge && fighter.hp && !portal.contains(fighter)) fighter.dashRequested = true;
    if (cycle && !fighter.padCycle) switchWeapon(fighter);
    Object.assign(fighter, { padFire: fire, padDodge: dodge, padCycle: cycle });
  }
}

function pressTrigger(fighter, input, now = gameTime()) {
  if (!playing || pause.open || !fighter.hp || portal.contains(fighter) || fighter.triggers.has(input)) return;
  if (!fighter.weapon) return;
  fighter.triggers.add(input);
  fighter.fireQueue = fighter.fireQueue.filter(until => until > now);
  if (fighter.fireQueue.length < 2) fighter.fireQueue.push(now + shotBuffer);
}

function advanceInput(from, to, advance) {
  const boundaries = new Set([to]);
  for (const [key, events] of presses) {
    const active = events.filter(press => press.end > from);
    presses.set(key, active);
    for (const { start, end } of active) {
      if (start > from && start < to) boundaries.add(start);
      if (end > from && end < to) boundaries.add(end);
    }
  }
  let time = from;
  for (const end of [...boundaries].sort((a, b) => a - b)) {
    const held = keys => Number(keys.some(key => presses.get(key).some(press => press.start <= time && time < press.end)));
    for (const fighter of humans) {
      const keys = fighter.keys;
      advance(fighter, end - time, held(keys.right) - held(keys.left), held(keys.down) - held(keys.up), end);
    }
    time = end;
  }
}

function clamp(value, lower, upper) {
  return Math.max(lower, Math.min(value, upper));
}

function wrap(value, limit) {
  return value < 0 ? value + limit : value >= limit ? value - limit : value;
}

function keepInside(fighter, now = simulationTime) {
  if (perks.canPass(fighter, now)) {
    fighter.x = wrap(fighter.x, width);
    fighter.y = wrap(fighter.y, height);
    return;
  }
  const margin = size * .5;
  fighter.x = clamp(fighter.x, margin, width - margin);
  fighter.y = clamp(fighter.y, margin, height - margin);
}

function spawn(fighter, point, now) {
  Object.assign(fighter, {
    x: point[0] * width, y: point[1] * height, vx: 0, vy: 0, hp: health,
    weapon: weapons[0], ammo: new Map([[weapons[0].id, weapons[0].ammo]]), nextShot: new Map(),
    walkTime: 0, idleWeight: 1, stopAt: 0, settleRate: gaitRate, wasWalking: false,
    cardinalTime: 0, fireQueue: [], repeatAt: now, fired: false, flashUntil: 0, stunnedUntil: 0,
    dash: null, dashRequested: false, dashReadyAt: now,
    respawnAt: 0, canFireAt: now + (fighter.keys ? 0 : 800),
    decisionAt: 0, plan: { dx: 0, dy: 0, fire: false }, focus: null, fireAt: null,
    lastSprite: null, aimSnapshot: null,
  });
  fighter.triggers.clear();
  if (!fighter.keys) fighter.evade = createNpcEvasion();
  fighter.direction = moveFacing(width / 2 - fighter.x, height / 2 - fighter.y);
  fighter.pips.textContent = "•".repeat(health);
  keepInside(fighter);
}

function canPickUp(fighter, found) {
  return Boolean(fighter.keys) || !fighter.weapon || (fighter.ammo.get(found.id) ?? 0) < found.ammo;
}

function advanceFighter(fighter, delta, dx, dy, now, aim, pace = fighter.speed) {
  if (!fighter.hp || portal.contains(fighter)) return;
  if (!controls.action) {
    aim = null;
    if (dx && dy) {
      if (Math.abs(dx) > Math.abs(dy) || (Math.abs(dx) === Math.abs(dy) && fighter.horizontalLast)) dy = 0;
      else dx = 0;
    }
  }
  if (fighter.dashRequested) {
    fighter.dashRequested = false;
    if (now >= fighter.dashReadyAt && now >= fighter.stunnedUntil) {
      if (perks.trySwap(fighter, now)) return;
      const [ax, ay] = aimVector(fighter.direction);
      const hasDirection = Boolean(dx || dy);
      fighter.dash = { dx: hasDirection ? dx : -ax, dy: hasDirection ? dy : -ay, until: now + 130 };
      fighter.dashReadyAt = now + 900;
    }
  }
  const dash = fighter.dash && now < fighter.dash.until;
  if (dash) {
    ({ dx, dy } = fighter.dash);
    pace = dashSpeed;
  }
  if (now < fighter.stunnedUntil) dx = dy = 0;
  const distance = Math.hypot(dx, dy);
  let oldX = fighter.x, oldY = fighter.y;
  fighter.vx = distance ? dx / distance * pace : 0;
  fighter.vy = distance ? dy / distance * pace : 0;
  if (distance) {
    if (!aim && !dash) {
      const next = moveFacing(dx, dy);
      const leavingDiagonal = Boolean(fighter.keys && fighter.wasWalking && fighter.direction.length === 2 &&
        next.length === 1 && fighter.direction.includes(next));
      fighter.cardinalTime = leavingDiagonal ? fighter.cardinalTime + delta : 0;
      if (!leavingDiagonal || fighter.cardinalTime >= 115) fighter.direction = next;
    }
    fighter.x += fighter.vx * delta / 1000;
    fighter.y += fighter.vy * delta / 1000;
    const rawX = fighter.x, rawY = fighter.y;
    keepInside(fighter, now);
    // Translate the start of the short movement segment to the exit side.
    if (perks.canPass(fighter, now)) {
      oldX += fighter.x - rawX;
      oldY += fighter.y - rawY;
    }
    fighter.walkTime += delta * (!fighter.keys ? (pace > fighter.speed ? 2.45 : .70) : dash ? 2.4 : gaitRate);
  } else {
    fighter.cardinalTime = 0;
    if (fighter.wasWalking) {
      const halfStep = gaitLength / 2;
      fighter.stopAt = (Math.floor(fighter.walkTime / halfStep) + 1) * halfStep;
      fighter.settleRate = Math.max(gaitRate, (fighter.stopAt - fighter.walkTime) / 240);
    }
    fighter.walkTime = Math.min(fighter.stopAt, fighter.walkTime + delta * fighter.settleRate);
  }
  if (controls.action && fighter.keys && now >= fighter.stunnedUntil) {
    if (!fighter.remote && fighter.pointer && !fighter.mouseDown && performance.now() >= fighter.pointer.until) {
      fighter.pointer = null;
    }
    const p = fighter.pointer;
    const direction = p ? aimDirection(p.x * width - fighter.x, p.y * height - fighter.y, 6) : fighter.aimDirection;
    if (direction) fighter.direction = direction;
  }
  if (aim && now >= fighter.stunnedUntil) {
    fighter.direction = steadyFacing(fighter.direction, aim.x - fighter.x, aim.y - fighter.y);
  }
  if (portal.tryEnter(fighter, oldX, oldY, now, fighters)) return;
  perks.collect(fighter, oldX, oldY, now, size);
  arenaObjects.collect(oldX, oldY, fighter.x, fighter.y, size * .21 + 21, now, found => {
    if (!canPickUp(fighter, found)) return false;
    fighter.ammo.set(found.id, (fighter.ammo.get(found.id) ?? 0) + found.ammo);
    fighter.weapon = found;
    return true;
  });
  fighter.wasWalking = Boolean(distance);
  const idle = Number(!fighter.wasWalking && fighter.walkTime >= fighter.stopAt);
  fighter.idleWeight += (idle - fighter.idleWeight) * -Math.expm1(-delta / 130);
}

function separate(fighters) {
  // Also resolve an expired/replaced pass while the player stands still.
  for (const fighter of fighters) keepInside(fighter);
  const distance = size * .34;
  for (let i = 0; i < fighters.length; i++) {
    for (let j = i + 1; j < fighters.length; j++) {
      const a = fighters[i];
      const b = fighters[j];
      let dx = b.x - a.x, dy = b.y - a.y;
      if (perks.canPass(a, simulationTime) && perks.canPass(b, simulationTime)) {
        dx -= Math.round(dx / width) * width;
        dy -= Math.round(dy / height) * height;
      }
      const gap = Math.hypot(dx, dy);
      if (gap >= distance) continue;
      const shift = (distance - gap) / 2;
      const ux = gap ? dx / gap : 1;
      const uy = gap ? dy / gap : 0;
      a.x -= ux * shift;
      a.y -= uy * shift;
      b.x += ux * shift;
      b.y += uy * shift;
      keepInside(a);
      keepInside(b);
    }
  }
}

function nearestOpponent(fighter, live) {
  let nearest;
  let gap = Infinity;
  for (const other of live) {
    if (other === fighter) continue;
    const distance = Math.hypot(other.x - fighter.x, other.y - fighter.y);
    if (distance < gap) {
      nearest = other;
      gap = distance;
    }
  }
  return nearest;
}

function registerHits(shot, x, y, nextX, nextY, padding, showImpact) {
  const now = simulationTime;
  const { owner, returning } = shot;
  let victim, hit;
  for (const target of fighters) {
    if (!target.hp || (!returning && target === owner) || portal.contains(target)) continue;
    const radius = size * .22 + padding;
    const centers = [target];
    if (perks.canPass(target, now)) edgeCopies(centers, { x: target.x, y: target.y }, radius, width, height);
    for (const center of centers) {
      const point = firstContact(x, y, nextX, nextY, center, radius);
      if (point && (!hit || point.t < hit.t)) {
        victim = target;
        hit = point;
      }
    }
  }
  if (!hit) return false;
  victim.splitKO = perks.canPass(victim, now);
  victim.hp = 0;
  victim.knock = Math.sign(shot.vx) || 1;
  victim.pips.textContent = "";
  victim.dash = null;
  victim.respawnAt = now + respawnDelay;
  victim.taken++;
  if (victim !== owner) {
    if (!owner.keys) owner.canFireAt = Math.max(owner.canFireAt, now + 1300);
    owner.kos++;
  }
  showImpact(hit);
  return true;
}

function fail(error) {
  stopped = true;
  status.textContent = error.message;
  status.hidden = false;
  console.error(error);
}

async function start() {
  const response = await fetch("assets/animations.json");
  if (!response.ok) throw new Error("Seznam animací se nepodařilo načíst.");
  const manifest = await response.json();
  const [renderer, shots] = await Promise.all([
    createRenderer(canvas, manifest, fail, maxHumans + maxBots + 1),
    createPistolShots(document.querySelector("#pistol-shots"), registerHits),
  ]);
  portal.setBodySamples(renderer.bodySamples);

  function resize() {
    if (!arena.clientWidth || !arena.clientHeight) return;
    if (!width || !height) {
      width = Math.max(640, screen.width || arena.clientWidth);
      height = Math.max(480, screen.height || arena.clientHeight);
      world.style.width = `${width}px`;
      world.style.height = `${height}px`;
      size = .75 * Math.min(196, width * .48, height * .63);
      arenaObjects.resize(width, height, size * .5);
      portal.resize(width, height, size * .5);
      wallpaper.resize(width, height);
      renderer.resize(width, height);
    }
    const scale = Math.min(arena.clientWidth / width, arena.clientHeight / height);
    world.style.setProperty("--arena-scale", scale);
  }

  resize();
  new ResizeObserver(resize).observe(arena);
  const clock = simulationClock();
  let current = [], previous = [];

  function shotVector(fighter, x, y) {
    const target = fighter.pointer;
    if (controls.action && target) {
      const dx = target.x * width - x, dy = target.y * height - y;
      const length = Math.hypot(dx, dy);
      if (length > .001) return [dx / length, dy / length];
    }
    return aimVector(fighter.direction);
  }

  function advanceNpc(npc, delta, now, live) {
    npc.focus = trackOpponent(npc, npc.focus, live);
    if (now >= npc.decisionAt) {
      npc.decisionAt = now + 810 + Math.random() * 260;
      npc.plan = planNpc(
        npc, npc.focus, arenaObjects.nearestPickup(npc, found => canPickUp(npc, found)),
        policy, width, height,
      );
      const target = npc.focus;
      npc.aimSnapshot = target && npc.plan.fire ? {
        target,
        x: target.x + (Math.random() - .5) * 32,
        y: target.y + (Math.random() - .5) * 32,
        readyAt: now + 220 + Math.random() * 220,
      } : null;
    }
    const threats = shots.threats(npc, size * .29);
    for (const shooter of humans) {
      if (!shooter.hp || !shooter.weapon || portal.contains(shooter) || now < shooter.stunnedUntil ||
          (shooter.dash && now < shooter.dash.until)) continue;
      const rig = actorSprite(shooter, now, true);
      const muzzle = manifest.muzzles[rig.name][rig.frame];
      const [x, y] = muzzlePoint(rig.x, rig.y, size, rig.stretch, rig.sway, muzzle, manifest.cell);
      const [dx, dy] = shotVector(shooter, x, y);
      const projectile = shooter.weapon.projectile;
      const speed = projectile.speed;
      const radius = size * (.29 + projectile.size * (projectile.hitScale ?? .15));
      const threat = lineThreat(npc, shooter, x, y, dx * speed / Math.hypot(dx, dy),
        dy * speed / Math.hypot(dx, dy), radius, Math.min(.60, 480 / speed));
      if (threat) threats.push({ ...threat, time: threat.time + .26 });
    }
    threats.sort((a, b) => a.time - b.time);
    const margin = size * .5;
    const evade = npc.evade(threats, npc, {
      left: margin, right: width - margin, top: margin, bottom: height - margin,
    }, now);

    npc.fireAt = null;
    if (evade?.type === "dash") {
      const dx = evade.point.x - npc.x;
      const dy = evade.point.y - npc.y;
      advanceFighter(npc, delta, dx, dy, now, npc.focus,
        Math.min(365, Math.hypot(dx, dy) * 1000 / delta));
      return;
    }
    const aim = npc.focus;
    if (!evade && npc.plan.fire && aim && npc.weapon &&
        npc.aimSnapshot?.target === aim && now >= npc.aimSnapshot.readyAt) {
      const distance = Math.hypot(aim.x - npc.x, aim.y - npc.y);
      if (distance < 385) npc.fireAt = npc.aimSnapshot;
    }
    // In Classic, line up on one axis, then walk toward the target to face it.
    if (!controls.action && npc.fireAt) {
      const dx = npc.fireAt.x - npc.x, dy = npc.fireAt.y - npc.y;
      const horizontal = Math.abs(dx) > Math.abs(dy);
      const align = Math.min(Math.abs(dx), Math.abs(dy)) > size * .12;
      const alongX = horizontal !== align;
      advanceFighter(npc, delta, alongX ? dx : 0, alongX ? 0 : dy, now);
      return;
    }
    const move = !evade && (now < npc.decisionAt - 235 || !npc.weapon);
    advanceFighter(npc, delta, move ? npc.plan.dx : 0, move ? npc.plan.dy : 0, now, npc.fireAt ?? aim);
  }

  function generatedClipName(fighter) {
    return `${fighter.weapon?.id ?? "bare"}-${fighter.direction}-generated`;
  }

  function actorSprite(fighter, now, preview = false) {
    const grip = fighter.weapon?.grip ?? "bare";
    const direction = fighter.direction;
    const name = generatedClipName(fighter);
    const walking = fighter.wasWalking || fighter.walkTime < fighter.stopAt;
    const timeline = walking ? manifest.clips[name] : manifest.idleClips[name];
    const duration = timeline.at(-1)[0];
    const time = walking ? fighter.walkTime * duration / gaitLength : now;
    const frame = timeline.find(([end]) => time % duration < end)[1];
    const rigid = grip === "two" || grip === "acorn";
    const phase = fighter.walkTime * 2 * Math.PI / gaitLength;
    const stretch = 1 + .024 * fighter.idleWeight * Math.sin(now / 430) +
      .009 * (1 - fighter.idleWeight) * Math.cos(phase * 2);
    const sway = size * (.015 * fighter.idleWeight * Math.sin(now / 680) +
      .012 * (1 - fighter.idleWeight) * Math.sin(phase));
    const sprite = {
      id: fighter.id, hp: fighter.hp, name, frame, size, grip, direction,
      bodyX: fighter.x, bodyY: fighter.y,
      x: fighter.x + (rigid ? .34 * sway : 0),
      y: fighter.y - (rigid ? .34 * size * (stretch - 1) : 0),
      stretch: 1,
      sway: 0,
      flash: Math.max(0, (fighter.flashUntil - now) / 230) * .75,
    };
    const muzzle = manifest.muzzles[name]?.[frame];
    const point = muzzle ? muzzlePoint(sprite.x, sprite.y, size, sprite.stretch, sprite.sway, muzzle, manifest.cell) : null;
    if (preview) return sprite;
    if (perks.canPass(fighter, now)) {
      sprite.split = fighter.x < size / 2 || width - fighter.x < size / 2 ||
        fighter.y < size / 2 || height - fighter.y < size / 2;
      if (point) {
        point[0] = wrap(point[0], width);
        point[1] = wrap(point[1], height);
      }
    }
    const aim = point && shotVector(fighter, ...point);
    setOverlay(fighter, sprite, aim, point, size);
    const weapon = fighter.weapon;
    if (point && weapon && now >= fighter.canFireAt &&
        now >= (fighter.nextShot.get(weapon.id) ?? 0)) {
      fighter.fireQueue = fighter.fireQueue.filter(until => until > now);
      let fire = fighter.fireQueue.length > 0 || (fighter.triggers.size > 0 && now >= fighter.repeatAt);
      if (!fighter.keys && fighter.fireAt && now >= fighter.stunnedUntil) {
        const dx = fighter.fireAt.x - point[0];
        const dy = fighter.fireAt.y - point[1];
        const error = Math.abs(dx * aim[1] - dy * aim[0]) / Math.hypot(...aim);
        fire = dx * aim[0] + dy * aim[1] > 0 && error < size * .26;
      }
      if (fire) {
        fighter.fireQueue.shift();
        shots.fire(direction, ...point, size, weapon.projectile, fighter, {}, perks.shotMode(fighter, now), aim);
        fighter.fired = true;
        fighter.repeatAt = now + (weapon.cooldown || 189);
        fighter.nextShot.set(weapon.id, now + Math.max(weapon.cooldown, fighter.keys ? 0 : 850));
        if (!fighter.keys) fighter.plan.fire = false;
        const remaining = fighter.ammo.get(weapon.id) - 1;
        if (remaining) fighter.ammo.set(weapon.id, remaining);
        else {
          fighter.ammo.delete(weapon.id);
          switchWeapon(fighter);
          fighter.fireQueue.length = 0;
          fighter.triggers.clear();
        }
      }
    }
    return sprite;
  }

  function knockout(f, now) {
    const t = clamp(1 - (f.respawnAt - now) / respawnDelay, 0, 1);
    const reduced = reducedMotion.matches;
    const ghost = Math.max(0, (t - .63) / .37);
    const name = reduced ? generatedClipName(f) : "knockout";
    const frame = reduced ? manifest.idleFrames[name] : Math.min(23, Math.floor(t * 24));
    return {
      id: f.id, split: f.splitKO, name, frame, size, stretch: 1, sway: 0,
      x: f.x + (reduced ? 0 : f.knock * size * .12 * Math.min(1, t * 3)),
      y: f.y - (reduced ? 0 : size * .22 * ghost * ghost),
      flash: reduced ? 0 : Math.max(0, .9 - 6*t) + ghost * .65,
      opacity: 1 - (reduced ? t : ghost ** 1.6),
    };
  }

  function update(timestamp) {
    if (stopped) return;
    requestAnimationFrame(update);
    if (pausedAt !== null) return;
    if (!playing || document.hidden || !width || !height) {
      if (!playing) shots.clear();
      return;
    }
    const now = gameTime(timestamp);
    if (roundPending) {
      clock.reset(now);
      previous = current = [];
    }
    const mix = clock.advance(now, simulate);
    // Display positions only. Collision tests, muzzle origins and network state
    // always use the unmodified fixed-step sprites.
    const visible = current.map(sprite => {
      const prior = previous.find(s => s.id === sprite.id);
      const shown = interpolateActor(sprite, prior, 1 - mix, 1);
      const fighter = fighters.find(f => f.id === sprite.id);
      if (fighter && !fighter.marker.hidden) {
        const shift = shown === sprite ? "" : `${shown.x - sprite.x}px ${shown.y - sprite.y}px`;
        fighter.marker.style.translate = fighter.tip.style.translate = shift;
      }
      if (fighter && !fighter.hp) fighter.halo(shown);
      return shown;
    });
    shots.present(mix);
    showEdges(visible, width, height);
    wallpaper.rustle(visible, reducedMotion.matches);
    renderer.draw(visible.sort((a, b) => a.y - b.y), width, height);
    status.hidden = true;
  }

  function simulate(now, tick, remaining) {
    simulationTime = now;
    const delta = tick === 0 ? 0 : stepMs;
    const from = now - delta;
    if (roundPending) {
      fighters.forEach((fighter, index) => spawn(fighter, starts[index], now));
      shots.clear();
      portal.reset(now);
      lan.scene(width, height, size, wallpaper.snapshot());
      perks.reset(now);
      nextObservation = now;
      roundPending = false;
    }
    for (const fighter of fighters) {
      if (fighter.hp || now < fighter.respawnAt) continue;
      const rivals = fighters.filter(other => other !== fighter && other.hp && !portal.contains(other));
      const spawnSpace = point => Math.min(...rivals.map(other => Math.hypot(other.x - point[0] * width, other.y - point[1] * height)));
      const safest = starts.reduce((best, point) => spawnSpace(point) > spawnSpace(best) ? point : best);
      spawn(fighter, safest, now);
    }
    arenaObjects.update(now, fighters.filter(fighter => fighter.hp), portal.entrancePoint(), perks.pickupPositions);
    advancePads(now);
    if (delta) advanceInput(from, now, advanceFighter);
    const live = fighters.filter(fighter => fighter.hp && !portal.contains(fighter));
    if (delta) {
      const decoy = portal.decoyTarget(now);
      const targets = decoy ? [...live, decoy] : live;
      for (const bot of bots) if (bot.hp) advanceNpc(bot, delta, now, targets);
    }
    separate(live);
    if (now >= nextObservation) {
      nextObservation = now + 135;
      for (const player of humans) {
        if (!live.includes(player) || now < player.stunnedUntil) continue;
        policy.observe({
          x: player.x, y: player.y, dx: player.vx, dy: player.vy,
          opponent: nearestOpponent(player, live),
          pickup: arenaObjects.nearestPickup(player, found => canPickUp(player, found)),
          stock: player.ammo.get(player.weapon?.id) ?? 0, fired: player.fired,
        });
        player.fired = false;
      }
    }

    portal.update(now, live, reducedMotion.matches);
    perks.update(now, fighters, width, height, portal.entrancePoint());
    shots.draw(delta, width, height);
    const sprites = [];
    for (const fighter of fighters) {
      if (!fighter.hp) {
        fighter.marker.hidden = fighter.tip.hidden = true;
        const ghost = knockout(fighter, now);
        sprites.push(ghost);
        fighter.halo(ghost);
        continue;
      }
      fighter.halo(null);
      if (!portal.contains(fighter)) {
        const sprite = actorSprite(fighter, now);
        fighter.lastSprite = sprite;
        sprites.push(sprite);
      } else {
        fighter.marker.hidden = fighter.tip.hidden = true;
        if (portal.contains(fighter)) {
          portal.draw(now, sprites, reducedMotion.matches, () => actorSprite(fighter, now, true));
        }
      }
    }
    for (const fighter of fighters) fighter.updateCard();
    const disguise = portal.drawDecoy(now, sprites, reducedMotion.matches, fighter => actorSprite(fighter, now, true));
    if (disguise) {
      const { fighter, sprite } = disguise;
      const muzzle = manifest.muzzles[sprite.name]?.[sprite.frame];
      const aim = muzzle ? aimVector(sprite.direction) : null;
      const point = muzzle ? muzzlePoint(sprite.x, sprite.y, size, sprite.stretch, sprite.sway, muzzle, manifest.cell) : null;
      setOverlay(fighter, sprite, aim, point, size);
    }
    previous = current;
    current = sprites.sort((a, b) => a.y - b.y);
    if (lan.due(tick, remaining)) {
      lan.frame({
        tick,
        sprites: sprites.map(({id, name, frame, x, y, size, stretch, sway, flash, opacity, clipY, split}) =>
          [id, name, frame, x, y, size, stretch, sway, flash, opacity, clipY, split]),
        actors: fighters.map(f => [f.id, f.hp, f.kos, f.taken, !f.marker.hidden,
          f.tip.hidden ? null : [f.tip.dataset.tip, parseFloat(f.tip.style.left), parseFloat(f.tip.style.top),
            parseFloat(f.tip.style.getPropertyValue("--heading"))]]),
        shots: shots.snapshot(), pickups: arenaObjects.snapshot(), portal: portal.snapshot(), perks: perks.snapshot(),
      }, humans);
    }
  }

  requestAnimationFrame(update);
}

// Guests load the atlases in lan-view.js after joining, only once.
let loading;
function prepareArena() {
  loading ??= start().catch(fail);
}
document.querySelector("#local-game").addEventListener("click", prepareArena);
document.querySelector("#host-game").addEventListener("click", prepareArena);
