import { weapons } from "./weapons.js";
import { lineThreat } from "./arena-npc.js";
import { advanceEdgeShot } from "./edge-shot.js";

const directions = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];

export function aimVector(direction) {
  return [
    Number(direction.includes("e")) - Number(direction.includes("w")),
    Number(direction.includes("s")) - Number(direction.includes("n")),
  ];
}

export function muzzlePoint(x, y, size, stretch, sway, [mx, my], cell) {
  return [
    x + (mx / cell - .5) * size + sway * (.84 - my / cell),
    y + (my / cell - .5) * size + (my / cell - .84) * size * (stretch - 1),
  ];
}

function acornLift(shot, distance) {
  const bounce = distance / shot.hop;
  const phase = bounce % 1;
  const height = shot.size * 2 * Math.max(.34, .84 ** (1 + Math.floor(bounce)));
  return 4 * height * phase * (1 - phase);
}

function pistolHeading(angle) {
  const step = Math.PI / 4;
  const index = Math.round(angle / step);
  return { direction: directions[(index + 10) % 8], rotation: angle - index * step };
}

function positionSprite(shot) {
  const radius = shot.size / 2;
  const translation = `translate(${shot.x - radius}px, ${shot.y - radius}px)`;
  // Rotate around the projectile's center before translating it into the arena.
  shot.sprite.style.transform = shot.angle === undefined
    ? translation
    : `${translation} rotate(${shot.angle}rad)`;
  if (shot.hop) {
    const bounce = shot.distance / shot.hop;
    const lift = acornLift(shot, shot.distance);
    shot.sprite.style.setProperty("--lift", `${lift}px`);
    shot.sprite.style.setProperty("--spin", `${bounce * .85}turn`);
  }
}

export function projectileRange(width, height, vx, vy, fraction) {
  return Math.min(width / Math.abs(vx), height / Math.abs(vy)) * Math.hypot(vx, vy) * fraction;
}

export async function createPistolShots(layer, findHits) {
  const sprites = Object.fromEntries(await Promise.all(
    directions.map(async (direction) => {
      const sprite = new Image();
      sprite.src = `assets/projectiles/strela-${direction}.png`;
      await sprite.decode();
      return [direction, sprite];
    })
  ));
  let sequence = 0;
  const effects = new Map();
  function transient(sprite, type, x, y, size = 0) {
    const id = ++sequence;
    effects.set(id, [id, type, x, y, size]);
    sprite.style.left = `${x}px`;
    sprite.style.top = `${y}px`;
    sprite.addEventListener("animationend", event => {
      if (event.target !== sprite) return;
      effects.delete(id);
      sprite.remove();
    });
    layer.append(sprite);
  }
  function showImpact({ x, y }, size) {
    const sprite = document.createElement("span");
    sprite.className = "impact-burst";
    sprite.style.width = sprite.style.height = Math.max(66, size) + "px";
    sprite.innerHTML = `<svg viewBox="0 0 100 100">
      <path d="M47 24 61 2 62 30 88 17 74 40 99 47 72 56 85 81 59 69 48 97 40 70 11 84 26 58 2 45 32 41 20 9Z" fill="#ffb434" stroke="#743918" stroke-width="3" stroke-linejoin="round"/>
      <path d="M44 40 55 24 57 42 74 38 62 52 73 66 53 60 46 78 40 58 23 54 39 48 34 31Z" fill="#fffadc"/>
    </svg>`;
    for (let i = 0; i < 7; i++) {
      const spark = document.createElement("i");
      spark.style.setProperty("--angle", i * 360 / 7 + "deg");
      spark.style.setProperty("--reach", (i % 2 ? -490 : -350) + "%");
      sprite.append(spark);
    }
    transient(sprite, "impact", x, y, size);
  }
  function paintPulse(x, y, kind) {
    const sprite = document.createElement("span");
    sprite.className = `edge-pulse ${kind}`;
    transient(sprite, kind, x, y);
  }
  function drawAcornDust(shot, oldDistance, nextX, nextY) {
    const landing = shot.hop ? Math.floor(shot.distance / shot.hop) : 0;
    if (landing < 1 || oldDistance >= landing * shot.hop) return;
    const fraction = (landing * shot.hop - oldDistance) / (shot.distance - oldDistance);
    const dust = document.createElement("span");
    dust.className = "acorn-dust";
    transient(dust, "dust", shot.x + (nextX - shot.x) * fraction, shot.y + (nextY - shot.y) * fraction);
  }
  function traceHits(shot, x, y, nextX, nextY, distance = shot.distance) {
    const contact = (ax, ay, bx, by) => findHits(shot, ax, ay, bx, by,
      shot.size * shot.hitScale, point => showImpact(point, shot.impactSize));
    if (!shot.hop) return contact(x, y, nextX, nextY);

    // Split at landings. Bound each parabolic chord's vertical error to 0.02 px.
    const dx = nextX - x, dy = nextY - y;
    const length = Math.hypot(dx, dy);
    const step = shot.hop * Math.sqrt(.02 / (2 * shot.size));
    let ax = x, ay = y - acornLift(shot, distance);
    for (let start = distance; start < distance + length;) {
      const landing = (Math.floor(start / shot.hop) + 1) * shot.hop;
      const end = Math.min(landing, distance + length);
      const count = Math.ceil((end - start) / step);
      for (let i = 1; i <= count; i++) {
        const d = start + (end - start) * i / count;
        const t = (d - distance) / length;
        const bx = x + dx * t, by = y + dy * t - acornLift(shot, d);
        if (contact(ax, ay, bx, by)) return true;
        ax = bx;
        ay = by;
      }
      start = end;
    }
    return false;
  }
  const shots = [];
  const remote = new Map();
  let lastEffect = 0;
  function snapshot() {
    return [shots.map(s => [s.id, s.type, s.x, s.y, s.size, s.distance,
      s.vx, s.vy, s.sprite.style.opacity]), [...effects.values()]];
  }
  function restore([active, events]) {
    const visible = new Set();
    for (const [id, type, x, y, size, distance, vx, vy, opacity] of active) {
      const projectile = weapons.find(w => w.id === type)?.projectile;
      if (!projectile) continue;
      visible.add(id);
      const angle = Math.atan2(vy, vx);
      const { direction, rotation } = pistolHeading(angle);
      let sprite = remote.get(id);
      if (!sprite) {
        sprite = projectile.className ? document.createElement("span") : sprites[direction].cloneNode();
        sprite.className = projectile.className ?? "";
        layer.append(sprite);
        remote.set(id, sprite);
      }
      if (!projectile.className && sprite.src !== sprites[direction].src) sprite.src = sprites[direction].src;
      sprite.style.width = sprite.style.height = `${size}px`;
      sprite.style.opacity = opacity;
      positionSprite({sprite, x, y, size, distance, hop: projectile.hop, angle: type === "spark" ? angle : type === "pistol" ? rotation : undefined});
    }
    for (const [id, sprite] of remote) {
      if (visible.has(id)) continue;
      sprite.remove();
      remote.delete(id);
    }
    for (const [id, type, x, y, size] of events) {
      if (id <= lastEffect) continue;
      lastEffect = id;
      if (type === "impact") showImpact({x, y}, size);
      else if (type === "mirror" || type === "wrap") paintPulse(x, y, type);
      else {
        const node = document.createElement("span");
        node.className = type === "dust" ? "acorn-dust" : "spark-muzzle";
        transient(node, type, x, y);
      }
    }
  }
  return {
    snapshot, restore,
    fire(direction, startX, startY, size, projectile, owner, volley, edgeMode, vector = aimVector(direction)) {
      const [dx, dy] = vector;
      const heading = projectile.className ? null : pistolHeading(Math.atan2(dy, dx));
      const length = Math.hypot(dx, dy);
      const diameter = size * projectile.size;
      const spark = projectile.className === "spark-shot";
      if (spark) {
        const flash = document.createElement("span");
        flash.className = "spark-muzzle";
        transient(flash, "flash", startX, startY);
      }
      for (const spread of projectile.spread) {
        const vx = (dx * Math.cos(spread) - dy * Math.sin(spread)) * projectile.speed / length;
        const vy = (dx * Math.sin(spread) + dy * Math.cos(spread)) * projectile.speed / length;
        let sprite;
        if (projectile.className) {
          sprite = document.createElement("span");
          sprite.className = projectile.className;
          sprite.style.width = `${diameter}px`;
          sprite.style.height = `${diameter}px`;
        } else {
          sprite = sprites[heading.direction].cloneNode();
          sprite.alt = "";
          sprite.width = diameter;
          sprite.height = diameter;
        }
        const shot = {
          id: ++sequence,
          type: weapons.find(w => w.projectile === projectile)?.id,
          sprite,
          owner,
          volley,
          x: startX,
          y: startY,
          vx,
          vy,
          size: diameter,
          initialSize: diameter,
          distance: 0,
          edgeMode,
          reflections: 0,
          hop: projectile.hop,
          range: projectile.range,
          growth: projectile.growth,
          hitScale: projectile.hitScale ?? .15,
          angle: spark ? Math.atan2(vy, vx) : heading?.rotation,
          leaveTrace: spark,
          impactSize: size * projectile.impact,
        };
        if (edgeMode) {
          if (shot.hop) shot.onTravel = (old, x, y) => drawAcornDust(shot, old, x, y);
        }
        positionSprite(shot);
        layer.append(sprite);
        shots.push(shot);
      }
    },
    draw(delta, width, height) {
      for (let i = shots.length - 1; i >= 0; i--) {
        const shot = shots[i];
        shot.oldX = shot.x;
        shot.oldY = shot.y;
        shot.oldDistance = shot.distance;
        if (shot.edgeMode) {
          const hit = (x, y, nextX, nextY) => traceHits(shot, x, y, nextX, nextY);
          const { expired } = advanceEdgeShot(shot, delta / 1000, width, height, hit, paintPulse);
          if (expired) {
            shots.splice(i, 1);
            shot.sprite.remove();
            continue;
          }
          if (shot.angle !== undefined) shot.angle = Math.atan2(shot.vy, shot.vx);
          if (shot.sprite instanceof HTMLImageElement) {
            const { direction, rotation } = pistolHeading(Math.atan2(shot.vy, shot.vx));
            shot.angle = rotation;
            if (shot.sprite.src !== sprites[direction].src) shot.sprite.src = sprites[direction].src;
          }
          positionSprite(shot);
          continue;
        }
        let travelTime = delta / 1000;
        let expired = false;
        const oldDistance = shot.distance;
        if (shot.range) {
          shot.limit ??= projectileRange(width, height, shot.vx, shot.vy, shot.range);
          const speed = Math.hypot(shot.vx, shot.vy);
          travelTime = Math.min(travelTime, (shot.limit - shot.distance) / speed);
          shot.distance = Math.min(shot.limit, shot.distance + speed * travelTime);
          const progress = shot.distance / shot.limit;
          expired = progress >= 1 - 1e-8;
          shot.size = shot.initialSize * (1 + (shot.growth - 1) * progress);
          shot.sprite.style.width = `${shot.size}px`;
          shot.sprite.style.height = `${shot.size}px`;
          shot.sprite.style.opacity = String(Math.min(1, (1 - progress) / .22));
        }
        if (!shot.range) shot.distance += Math.hypot(shot.vx, shot.vy) * travelTime;
        const nextX = shot.x + shot.vx * travelTime;
        const nextY = shot.y + shot.vy * travelTime;
        if (traceHits(shot, shot.x, shot.y, nextX, nextY, oldDistance)) {
          shots.splice(i, 1);
          shot.sprite.remove();
          continue;
        }
        drawAcornDust(shot, oldDistance, nextX, nextY);
        shot.x = nextX;
        shot.y = nextY;
        const radius = shot.size / 2;
        if (expired || shot.x < -radius || shot.x > width + radius || shot.y < -radius || shot.y > height + radius) {
          shots.splice(i, 1);
          if (shot.leaveTrace) {
            // End collision immediately, but retain the projectile artwork through a paint.
            const padding = radius * .65;
            shot.x = Math.max(padding, Math.min(width - padding, nextX));
            shot.y = Math.max(padding, Math.min(height - padding, nextY));
            positionSprite(shot);
            shot.sprite.addEventListener("animationend", () => shot.sprite.remove(), { once: true });
            shot.sprite.classList.add("spark-spent");
          } else {
            shot.sprite.remove();
          }
        } else {
          positionSprite(shot);
        }
      }
    },
    present(mix) {
      for (const shot of shots) {
        if (shot.oldX === undefined) continue;
        const dx = shot.x - shot.oldX, dy = shot.y - shot.oldY;
        const travel = shot.distance - shot.oldDistance;
        if (Math.hypot(dx, dy) > travel + 1) continue; // Wrapped at an edge.
        positionSprite({ ...shot, x: shot.oldX + dx * mix, y: shot.oldY + dy * mix,
          distance: shot.oldDistance + travel * mix });
      }
    },
    threats(fighter, radius) {
      const threats = [];
      for (const shot of shots) {
        if (shot.owner === fighter && !shot.returning) continue;
        const threat = lineThreat(fighter, shot.owner, shot.x, shot.y, shot.vx, shot.vy,
          radius + shot.size * shot.hitScale, .26);
        if (threat) threats.push({ ...threat, volley: shot.volley });
      }
      return threats;
    },
    clear() {
      shots.length = 0;
      effects.clear();
      remote.clear();
      lastEffect = 0;
      if (layer.firstChild) layer.replaceChildren();
    },
  };
}

