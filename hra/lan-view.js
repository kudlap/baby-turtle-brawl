import { playbackQueue, interpolateActor, interpolateShots } from "./timing.js";
import { createRenderer } from "./webgpu-renderer.js";
import { createFighter, setOverlay } from "./fighter-ui.js";
import { createArenaWallpaper } from "./arena-wallpaper.js";
import { createArenaObjects } from "./arena-objects.js";
import { createArenaPerks, showEdges } from "./arena-perks.js";
import { createPortalVfx } from "./portal-vfx.js";
import { createPistolShots } from "./pistol-shots.js";
import { weapons } from "./weapons.js";

// The invitation server shuts down at kickoff. Keep weapon art for this
// guest document even if the browser evicts the decoded images before play.
async function preloadWeapon(weapon) {
  const response = await fetch(weapon.image);
  if (!response.ok) throw new Error("Chybí obrázek zbraně.");
  const img = new Image();
  img.src = URL.createObjectURL(await response.blob());
  await img.decode();
  weapon.image = img.src;
}

export async function createView(choose) {
  const arena = document.querySelector("#arena");
  const world = document.querySelector("#arena-world");
  const canvas = document.querySelector("#game");
  const status = document.querySelector("#status");
  const scores = document.querySelector("#arena-scores");
  const markers = document.querySelector("#fighter-overlays");
  const wallpaper = createArenaWallpaper(document.querySelectorAll(".arena-depth"));
  const portal = createPortalVfx(document.querySelector("#arena-portal"));
  const pickups = createArenaObjects(document.querySelector("#weapon-pickups"), document.querySelector(".arena-hud"));
  const perks = createArenaPerks(document.querySelector("#arena-perks"));
  const manifest = await (await fetch("assets/animations.json")).json();
  const fail = error => {
    status.hidden = false;
    status.textContent = error.message;
  };
  const [renderer, shots] = await Promise.all([
    createRenderer(canvas, manifest, fail, 9),
    createPistolShots(document.querySelector("#pistol-shots")),
    ...weapons.map(preloadWeapon),
  ]);
  const actors = new Map();
  const names = new Map();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const queue = playbackQueue();
  let localSprite;
  let width, height, size, me, sequence = 0, raf, paused = false;
  function schedule() {
    if (!paused && !raf && width && queue.length) raf = requestAnimationFrame(draw);
  }
  function fit() {
    if (!width || !height) return;
    world.style.setProperty("--arena-scale", Math.min(arena.clientWidth / width, arena.clientHeight / height));
  }
  new ResizeObserver(fit).observe(arena);

  function draw(timestamp) {
    raf = null;
    if (paused || !width) return;
    const sample = queue.sample(timestamp);
    if (!sample) return;
    const {packet, next, mix, more} = sample;
    const sprites = packet.sprites.map(sprite => interpolateActor(sprite,
      next?.sprites.find(s => s.id === sprite.id), mix, next ? next.tick - packet.tick : 0));
    if (sprites.length > 9 || sprites.some(s => !Object.hasOwn(manifest.clips, s.name))) {
      fail(new Error("Liší se verze grafiky. Aktualizuj hru na obou PC."));
      return;
    }
    for (const [id, hp, kos, taken, marked, tip] of packet.actors) {
      if (!actors.has(id)) {
        const fighter = createFighter(id, null, 0, { local: id === me, choose, name: names.get(id) });
        actors.set(id, fighter);
        if (id === me) scores.lastElementChild.classList.add("guest-player");
      }
      const f = actors.get(id);
      const weapon = id === me ? weapons.find(w => w.id === packet.inventory[0]) :
        tip && weapons.find(w => w.tip === tip[0]);
      Object.assign(f, { hp, kos, taken, weapon });
      if (id === me) {
        f.ammo = new Map(packet.inventory[1]);
        perks.show(f, packet.inventory[2]);
      }
      f.updateCard();
      f.pips.textContent = hp ? "•" : "";
      f.halo(hp ? null : sprites.find(s => s.id === id));
      const sprite = marked && sprites.find(s => s.id === id);
      if (sprite) {
        const base = packet.sprites.find(s => s.id === id);
        const point = tip && [tip[1] + sprite.x - base.x, tip[2] + sprite.y - base.y];
        setOverlay(f, sprite, tip && [Math.cos(tip[3]), Math.sin(tip[3])], point, size);
      } else f.marker.hidden = f.tip.hidden = true;
    }
    pickups.restore(packet.pickups);
    perks.restore(packet.perks);
    shots.restore(interpolateShots(packet.shots, next?.shots, mix));
    portal.clear();
    for (const [kind, ...args] of packet.portal) {
      if (kind === "opening") portal.opening(...args.slice(0, 4), reduced.matches, args[5]);
      if (kind === "destination") portal.destination(args[0], args[1], reduced.matches, args[3]);
      if (kind === "preview") portal.preview(args[0], args[1], reduced.matches);
    }
    localSprite = sprites.find(s => s.id === me);
    showEdges(sprites, width, height);
    wallpaper.rustle(sprites, reduced.matches);
    renderer.draw(sprites.sort((a, b) => a.y - b.y), width, height);
    status.hidden = true;
    if (more) schedule();
  }
  function pause(value) {
    paused = value;
    world.classList.toggle("paused", paused);
    cancelAnimationFrame(raf);
    raf = null;
    queue.reset();
  }
  return {
    aimOffset(point) {
      return localSprite && [point.x * width - localSprite.x, point.y * height - localSprite.y];
    },
    start(player, roster, botNames = []) {
      localSprite = null;
      names.clear();
      roster.forEach((name, i) => names.set(`P${i + 1}`, name));
      botNames.forEach((name, i) => names.set(`AI${i + 1}`, name));
      me = player;
      status.hidden = false;
      status.textContent = "Čekám na arénu…";
      pause(false);
    },
    scene(scene) {
      if (![scene.width, scene.height].every(n => Number.isInteger(n) && n > 0 && n <= 16384) ||
          scene.width * scene.height > 40000000) {
        fail(new Error("Nepodporovaná velikost arény."));
        return;
      }
      ({width, height, size} = scene);
      world.style.width = width + "px";
      world.style.height = height + "px";
      wallpaper.resize(width, height);
      wallpaper.restore(scene.wallpaper);
      portal.resize(width, height, size);
      renderer.resize(width, height);
      fit();
      schedule();
    },
    receive([packet, inventory]) {
      if (paused || !Number.isSafeInteger(packet.seq) || packet.seq <= sequence) return;
      if (!Array.isArray(inventory) || !Array.isArray(packet.actors) || packet.actors.length > 8 ||
          packet.actors.some(row => !Array.isArray(row) || !names.has(row[0])) ||
          !Array.isArray(packet.sprites) || packet.sprites.length > 9 ||
          !Array.isArray(packet.portal)) throw new Error("Neplatný snímek.");
      sequence = packet.seq;
      packet.inventory = inventory;
      packet.sprites = packet.sprites.map(([id, name, frame, x, y, size, stretch, sway, flash, opacity, clipY, split]) =>
        ({id, name, frame, x, y, size, stretch, sway, flash, split, opacity: opacity ?? 1, clipY: clipY ?? undefined}));
      queue.push(packet, performance.now());
      schedule();
    },
    pause,
    stop() {
      cancelAnimationFrame(raf);
      raf = width = null;
      queue.reset();
      sequence = 0;
      actors.clear();
      scores.replaceChildren();
      markers.replaceChildren();
      shots.clear();
      perks.reset(0);
      pickups.reset();
      portal.clear();
    },
  };
}
