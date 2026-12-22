import { clumps } from "./arena-wallpaper.js";
import { firstContact } from "./arena-objects.js";
import { aimVector } from "./pistol-shots.js";
import { contactResolution } from "./sprite-contact.js";
import { createPortalVfx, ease, unit, portalRadius, portalRim } from "./portal-vfx.js";

const visibleExitCount = 4;
const ambushCount = 2;
const starTime = 470;
const entryTime = 152;
const arrivalTime = 120;
const decoyFadeTime = 100;
const warningTime = 800;
const openTime = warningTime + 8000;
const previewDelay = () => 4000 + Math.random() * 2000;
const aperture = age => ease((age - warningTime) / 250) * ease((openTime - age) / 400);
const sparkEnvelope = age => ease(age / 160) * ease((openTime - age) / 160);

export function createArenaPortal(canvas, hud, pickupPositions) {
  const vfx = createPortalVfx(canvas);
  const visuals = [];
  function paint(kind, ...args) {
    visuals.push([kind, ...args]);
    vfx[kind](...args);
  }

  let width = 0;
  let height = 0;
  let margin = 0;
  let nextOpening = Infinity;
  let entrance;
  let state;
  let decoy;
  let bodySamples;
  let lastSpot;

  function bounds() {
    const side = Math.min(width / 2, Math.max(34, margin));
    const bottom = height - Math.min(height / 2, Math.max(34, margin));
    const top = Math.min(bottom, Math.max(margin, hud.offsetTop + hud.offsetHeight + 40));
    return { left: side, right: width - side, top, bottom };
  }

  function point({ u, v }) {
    const { left, right, top, bottom } = bounds();
    return { x: left + (right - left) * u, y: top + (bottom - top) * v };
  }

  function overlapsGrass(x, y) {
    // Includes the warning ellipse, swaying blade tips and the short front row.
    const r = portalRadius(margin * 2) * 1.2;
    return clumps.some(([u, v, scale]) => {
      const dx = Math.max(0, Math.abs(x - u * width) - 62 * scale);
      const dy = Math.max(0, v * height - 102 * scale - y, y - v * height - 18 * scale);
      return Math.hypot(dx / r, dy / (r * .7)) < 1;
    });
  }

  function randomSpot(avoid) {
    let best;
    let bestRoom = -Infinity;
    for (let attempt = 0; attempt < 30; attempt++) {
      const spot = { u: Math.random(), v: Math.random() };
      const { x, y } = point(spot);
      if (overlapsGrass(x, y)) continue;
      const room = Math.min(...avoid.map(other => Math.hypot(x - other.x, y - other.y)));
      if (room >= Math.max(128, margin * 2)) return spot;
      if (room > bestRoom) {
        bestRoom = room;
        best = spot;
      }
    }
    return best ?? state.origin;
  }

  function chooseEntrance(fighters) {
    const pickups = pickupPositions();
    const previous = lastSpot && point(lastSpot);
    const players = fighters.filter(fighter => fighter.keys);
    const human = players[Math.floor(Math.random() * players.length)];
    // Alternate opportunities near a player and across the arena, without favouring a fixed lane.
    const desired = Math.min(width, height) * (.28 + Math.random() * .38);
    let best, bestScore = -Infinity;
    for (let i = 0; i < 72; i++) {
      const spot = { u: .08 + Math.random() * .84, v: .08 + Math.random() * .80 };
      const { x, y } = point(spot);
      const distance = item => Math.hypot(x - item.x, y - item.y);
      if (overlapsGrass(x, y) || fighters.some(other => distance(other) < margin * 1.65) ||
          pickups.some(item => distance(item) < margin * 1.35)) continue;
      const separation = previous ? Math.min(distance(previous), Math.min(width, height) * .44) : 0;
      const score = separation * 2 - (human ? Math.abs(distance(human) - desired) : 0) + Math.random() * margin;
      if (score > bestScore) {
        best = spot;
        bestScore = score;
      }
    }
    return best;
  }

  function reset(now = Infinity) {
    entrance = state = decoy = null;
    lastSpot = null;
    nextOpening = now + 3000;
    visuals.length = 0;
    vfx.clear();
  }

  function beginArrival(at, direction) {
    state.arrivalAt = Math.max(at, state.enteredAt + entryTime);
    state.direction = direction;
    if (decoy) decoy.dismissedAt = state.arrivalAt;
  }

  function behind(target, rivals, avoid, closeToWall = false) {
    const { left, right, top, bottom } = bounds();
    if (!rivals.includes(target) || right <= left || bottom <= top) return;
    const [dx, dy] = aimVector(target.direction);
    const length = Math.hypot(dx, dy);
    const offsets = [[1.55, 0], [1.32, .67], [1.32, -.67], [.99, .66], [.99, -.66]];
    if (closeToWall) offsets.push([.63, .85], [.63, -.85], [.44, 1], [.44, -1]);
    for (const [back, side] of offsets) {
      const x = target.x + (-dx * back - dy * side) * margin / length;
      const y = target.y + (-dy * back + dx * side) * margin / length;
      if (x < left || x > right || y < top || y > bottom) continue;
      if (overlapsGrass(x, y)) continue;
      if (avoid.some(other => Math.hypot(other.x - x, other.y - y) < margin * .85)) continue;
      if (rivals.some(other => other !== target && Math.hypot(other.x - x, other.y - y) < margin)) continue;
      return { u: (x - left) / (right - left), v: (y - top) / (bottom - top) };
    }
  }

  function opponents(fighters) {
    return fighters.filter(fighter => fighter.hp && fighter !== state.fighter);
  }

  function chooseExit(fighters) {
    const avoid = [point(state.origin), ...state.exits.map(point)];
    const rivals = opponents(fighters);
    return behind(state.targets[state.highlight], rivals, avoid) ??
      randomSpot([...avoid, ...rivals, ...pickupPositions()]);
  }

  function chooseHiddenExit(fighters) {
    const origin = point(state.origin);
    const avoid = [origin, ...state.exits.map(point)];
    const rivals = opponents(fighters);
    const target = state.hiddenTarget;
    const preferred = behind(target, rivals, avoid, true) ?? behind(target, rivals, [origin], true);
    if (preferred) return preferred;
    const alternatives = rivals.filter(rival => rival !== target);
    const first = Math.floor(Math.random() * alternatives.length);
    for (let offset = 0; offset < alternatives.length; offset++) {
      const rival = alternatives[(first + offset) % alternatives.length];
      const spot = behind(rival, rivals, avoid, true) ?? behind(rival, rivals, [origin], true);
      if (spot) return spot;
    }
    return randomSpot([...avoid, ...rivals, ...pickupPositions()]);
  }

  function landing(center) {
    if (state.destination === state.origin) return center;
    const [dx, dy] = aimVector(state.direction);
    const distance = margin * .32 / Math.hypot(dx, dy);
    return {
      x: Math.max(margin, Math.min(width - margin, center.x + dx * distance)),
      y: Math.max(margin, Math.min(height - margin, center.y + dy * distance)),
    };
  }

  function update(now, fighters, reducedMotion) {
    visuals.length = 0;
    vfx.clear();
    if (decoy) {
      const elapsed = now - decoy.at;
      if (decoy.dismissedAt !== undefined && now >= decoy.dismissedAt + decoyFadeTime) {
        decoy = null;
      } else if (elapsed >= 0 && elapsed < arrivalTime && decoy.dismissedAt === undefined) {
        paint("destination", point(decoy.origin), elapsed / 1000, reducedMotion, elapsed / arrivalTime);
      }
    }
    if (state) {
      const elapsed = now - state.enteredAt;
      if (!state.destination && !state.hiding) {
        if (state.highlight === null || now - state.shownAt >= starTime) {
          if (state.exits.length === visibleExitCount) {
            const rivals = opponents(fighters);
            state.hiddenTarget = rivals[Math.floor(Math.random() * rivals.length)];
            state.hiding = true;
            decoy = { fighter: state.fighter, origin: state.origin, at: now };
          } else {
            state.highlight = state.exits.length;
            state.shownAt = now;
            state.exits.push(state.highlight === visibleExitCount - 1 ? state.origin : chooseExit(fighters));
          }
        }
      }
      if (state.destination && now >= state.arrivalAt) {
        const remaining = now - state.arrivalAt;
        const destination = point(state.destination);
        Object.assign(state.fighter, landing(destination), { direction: state.direction });
        if (remaining < arrivalTime) {
          const starAge = remaining / 1000;
          paint("destination", destination, starAge, reducedMotion, remaining / arrivalTime);
          return;
        }
        state = null;
        nextOpening = now + previewDelay();
      } else {
        if (elapsed < entryTime) {
          paint("opening", point(state.origin), state.entryAge + elapsed, aperture(state.entryAge),
            sparkEnvelope(state.entryAge), reducedMotion, unit(elapsed / entryTime));
        }
        if (state.destination || state.hiding) return;
        const starAge = (now - state.shownAt) / 1000;
        const marker = point(state.exits[state.highlight]);
        paint("preview", marker, starAge * 1000 / starTime, reducedMotion);
        return;
      }
    }

    if (entrance && now - entrance.openedAt >= openTime) {
      entrance = null;
      nextOpening = now + previewDelay();
    }
    if (!entrance && !state && now >= nextOpening) {
      const spot = chooseEntrance(fighters);
      if (spot) {
        lastSpot = spot;
        entrance = { spot, openedAt: now };
      } else {
        nextOpening = now + 250;
      }
    }

    if (entrance) {
      const age = now - entrance.openedAt;
      paint("opening", point(entrance.spot), age, aperture(age), sparkEnvelope(age), reducedMotion);
    }
  }

  function bodyContact(fighter, oldX, oldY, center, radius) {
    const sprite = fighter.lastSprite;
    const reach = margin * 1.5 + radius;
    if (Math.min(oldX, fighter.x) > center.x + reach || Math.max(oldX, fighter.x) < center.x - reach ||
        Math.min(oldY, fighter.y) > center.y + reach || Math.max(oldY, fighter.y) < center.y - reach) return;
    const c = Math.cos(portalRim.tilt);
    const s = Math.sin(portalRim.tilt);
    const padding = sprite ? sprite.size / contactResolution * .72 : 0;
    const major = radius + padding;
    const minor = radius * portalRim.depth + padding;
    const dx = fighter.x - oldX;
    const dy = fighter.y - oldY;
    const vx = (dx * c + dy * s) / major;
    const vy = (-dx * s + dy * c) / minor;
    const origin = { x: 0, y: 0 };
    const sweep = (x, y) => {
      const ox = (x * c + y * s) / major;
      const oy = (-x * s + y * c) / minor;
      if (Math.min(ox, ox + vx) > 1 || Math.max(ox, ox + vx) < -1 ||
          Math.min(oy, oy + vy) > 1 || Math.max(oy, oy + vy) < -1) return;
      return firstContact(ox, oy, ox + vx, oy + vy, origin, 1);
    };
    const samples = sprite && bodySamples?.(sprite);
    if (!samples?.length) return sweep(oldX - center.x, oldY - center.y);
    const left = oldX - center.x + sprite.x - sprite.bodyX - sprite.size / 2;
    const height = sprite.size * sprite.stretch;
    const top = oldY - center.y + sprite.y - sprite.bodyY - sprite.size / 2 + (sprite.size - height) * .84;
    let best;
    for (let i = 0; i < samples.length; i += 2) {
      const v = samples[i + 1];
      const contact = sweep(left + samples[i] * sprite.size + sprite.sway * (.84 - v), top + v * height);
      if (contact?.t === 0) return contact;
      if (contact && (!best || contact.t < best.t)) best = contact;
    }
    return best;
  }

  function tryEnter(fighter, oldX, oldY, now, fighters) {
    if (!entrance || !fighter.keys) return false;
    const power = aperture(now - entrance.openedAt);
    if (power < .12) return false;
    const origin = entrance.spot;
    const center = point(origin);
    const radius = portalRadius(margin * 2) * (.37 + .63 * power);
    const contact = bodyContact(fighter, oldX, oldY, center, radius);
    if (!contact) return false;

    const targets = fighters.filter(other => other !== fighter && other.hp)
      .sort((a, b) => Math.hypot(a.x - center.x, a.y - center.y) - Math.hypot(b.x - center.x, b.y - center.y))
      .slice(0, ambushCount);
    const sprite = fighter.lastSprite;
    const hitX = oldX + (fighter.x - oldX) * contact.t;
    const hitY = oldY + (fighter.y - oldY) * contact.t;
    const start = { x: ((sprite?.x ?? hitX) - center.x) / margin,
      y: ((sprite?.y ?? hitY) - center.y) / margin };
    state = { fighter, enteredAt: now, entryAge: now - entrance.openedAt,
      origin, exits: [], targets, highlight: null, start, sprite };
    entrance = null;
    Object.assign(fighter, center, { vx: 0, vy: 0, dash: null, dashRequested: false,
      wasWalking: false, stopAt: fighter.walkTime, lastSprite: null });
    fighter.triggers.clear();
    fighter.fireQueue.length = 0;
    return true;
  }

  function select(fighter, now, direction, fresh, fighters) {
    if (!state || state.fighter !== fighter) return false;
    if (state.hiding) {
      if (!fresh) return true;
      state.destination = chooseHiddenExit(fighters);
      state.hiding = false;
      beginArrival(now, direction);
      return true;
    }
    if (state.destination) return false;
    if (state.highlight !== null) {
      state.destination = state.exits[state.highlight];
      beginArrival(now, direction);
      return true;
    }
    return false;
  }

  function draw(now, sprites, reducedMotion, arrivalSprite) {
    const { destination, origin, enteredAt, arrivalAt, start } = state;
    const arriving = destination && now >= arrivalAt;
    const sprite = arriving ? arrivalSprite() : state.sprite;
    if (!sprite) return;
    const progress = arriving ? unit((now - arrivalAt) / arrivalTime) : unit((now - enteredAt) / entryTime);
    if (!arriving && progress >= 1) return;
    const center = point(arriving ? destination : origin);
    if (!arriving) {
      const align = ease(progress / .57);
      const fall = ease((progress - .11) / .86);
      const size = margin * 2 * (reducedMotion ? 1 : 1 - .11 * align);
      const x = center.x + start.x * margin * (1 - align);
      const y = center.y + start.y * margin * (1 - align) + (reducedMotion ? 0 : margin * .83 * fall);
      const lip = center.y + margin * (.13 + (1 - ease(progress / .46)) * 1.6);
      sprites.push({ ...sprite, x, y, size, flash: 0,
        opacity: reducedMotion ? 1 - ease(progress) : 1 - ease((progress - .81) / .19),
        clipY: reducedMotion ? undefined : lip });
      return;
    }
    const motion = exitMotion(progress, reducedMotion);
    const end = landing(center);
    const dx = end.x - center.x;
    const dy = end.y - center.y;
    const x = center.x + dx * motion.burst;
    const y = center.y + dy * motion.burst - motion.lift;
    const { size, opacity } = motion;
    sprites.push({ ...sprite, x, y, size, opacity, flash: 0 });
  }

  function exitMotion(progress, reducedMotion) {
    const burst = ease(1 - (1 - progress) ** 2.7);
    const envelope = progress < 1 ? Math.sin(Math.PI * progress) ** 2 : 0;
    return {
      burst,
      size: margin * 2 * (reducedMotion ? 1 : .17 + .83 * burst),
      opacity: ease(progress / .26),
      lift: reducedMotion ? 0 : envelope * margin * .22,
    };
  }

  function drawDecoy(now, sprites, reducedMotion, actorSprite) {
    if (!decoy || now < decoy.at) return;
    const fade = decoy.dismissedAt === undefined ? 1 : 1 - ease((now - decoy.dismissedAt) / decoyFadeTime);
    const motion = exitMotion(unit((now - decoy.at) / arrivalTime), reducedMotion);
    const center = point(decoy.origin);
    const sprite = {
      ...actorSprite(decoy.fighter), x: center.x, y: center.y - motion.lift,
      size: motion.size, opacity: motion.opacity * fade, flash: 0,
    };
    sprites.push(sprite);
    if (decoy.dismissedAt === undefined && now >= decoy.at + arrivalTime) {
      return { fighter: decoy.fighter, sprite };
    }
  }

  function decoyTarget(now) {
    if (!decoy || now < decoy.at || decoy.dismissedAt !== undefined) return;
    return Object.assign(decoy, point(decoy.origin));
  }

  reset();
  return {
    snapshot: () => visuals,
    entrancePoint: () => entrance && point(entrance.spot),
    reset, update, tryEnter, select, draw, drawDecoy, decoyTarget,
    setBodySamples(samples) { bodySamples = samples; },
    contains: fighter => state?.fighter === fighter,
    resize(nextWidth, nextHeight, nextMargin) {
      width = nextWidth;
      height = nextHeight;
      margin = nextMargin;
      vfx.resize(width, height, margin * 2);
    },
  };
}
