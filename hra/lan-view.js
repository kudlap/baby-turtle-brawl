import { createRenderer } from "./webgpu-renderer.js";
import { createFighter, setOverlay } from "./fighter-ui.js";
import { createArenaWallpaper } from "./arena-wallpaper.js";
import { createArenaObjects } from "./arena-objects.js";
import { createArenaPerks } from "./arena-perks.js";
import { createPortalVfx } from "./portal-vfx.js";
import { createPistolShots } from "./pistol-shots.js";
import { weapons } from "./weapons.js";

async function image(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

// A plain HTTP invitation may not have WebGPU. Draw the same atlas frames locally.
async function canvasRenderer(canvas, manifest) {
  const { cell, columns } = manifest;
  const atlases = new Map(await Promise.all(Object.keys(manifest.clips).map(async name =>
    [name, await image("assets/" + (manifest.atlases?.[name] ?? name + ".webp"))])));
  const ctx = canvas.getContext("2d");
  return {
    resize(w, h) { canvas.width = w; canvas.height = h; },
    draw(sprites, width, height) {
      ctx.clearRect(0, 0, width, height);
      for (const { name, x, y, size, stretch, frame, opacity, clipY, flash } of sprites) {
        ctx.save();
        if (clipY !== undefined) {
          ctx.beginPath();
          ctx.rect(0, 0, width, clipY);
          ctx.clip();
        }
        ctx.globalAlpha = opacity;
        if (flash) ctx.filter = `brightness(${1 + flash})`;
        const heightPx = size * stretch;
        ctx.drawImage(atlases.get(name), frame % columns * cell, Math.floor(frame / columns) * cell,
          cell, cell, x - size / 2, y - size / 2 + (size - heightPx) * .84, size, heightPx);
        ctx.restore();
      }
    },
  };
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
    navigator.gpu ? createRenderer(canvas, manifest, fail, 9) : canvasRenderer(canvas, manifest),
    createPistolShots(document.querySelector("#pistol-shots")),
    ...weapons.map(w => image(w.image)),
  ]);
  const actors = new Map();
  const names = new Map();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let width, height, size, me, pending, sequence = 0, raf;
  function fit() {
    if (!width || !height) return;
    world.style.setProperty("--arena-scale", Math.min(arena.clientWidth / width, arena.clientHeight / height));
  }
  new ResizeObserver(fit).observe(arena);

  function draw() {
    raf = null;
    if (!pending || !width) return;
    const packet = pending;
    pending = null;
    const sprites = packet.sprites.map(([id, name, frame, x, y, size, stretch, sway, flash, opacity, clipY]) =>
      ({id, name, frame, x, y, size, stretch, sway, flash, opacity: opacity ?? 1, clipY: clipY ?? undefined}));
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
      if (id === me) f.ammo = new Map(packet.inventory[1]);
      f.updateCard();
      f.pips.textContent = hp ? "•" : "";
      const sprite = marked && sprites.find(s => s.id === id);
      if (sprite) setOverlay(f, sprite, tip && [Math.cos(tip[3]), Math.sin(tip[3])], tip?.slice(1), size);
      else f.marker.hidden = f.tip.hidden = true;
    }
    pickups.restore(packet.pickups);
    perks.restore(packet.perks);
    shots.restore(packet.shots);
    portal.clear();
    for (const [kind, ...args] of packet.portal) {
      if (kind === "opening") portal.opening(...args.slice(0, 4), reduced.matches, args[5]);
      if (kind === "destination") portal.destination(args[0], args[1], reduced.matches, args[3]);
      if (kind === "preview") portal.preview(args[0], args[1], reduced.matches);
    }
    renderer.draw(sprites, width, height);
    status.hidden = true;
  }
  function pause(paused) {
    world.classList.toggle("paused", paused);

  }
  return {
    start(player, roster, botNames = []) {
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
      if (pending && !raf) raf = requestAnimationFrame(draw);
    },
    receive([packet, inventory]) {
      if (packet.seq <= sequence) return;
      sequence = packet.seq;
      packet.inventory = inventory;
      pending = packet;
      if (!raf && width) raf = requestAnimationFrame(draw);
    },
    pause,
    stop() {
      cancelAnimationFrame(raf);
      raf = pending = width = null;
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
