import { controls } from "./match-setup.js";
import { muzzlePoint } from "./pistol-shots.js";

const picker = document.querySelector("#mode-picker");
const change = document.querySelector("#change-mode");
const cards = [...picker.querySelectorAll("button")];
const contexts = cards.map(card => card.querySelector("canvas").getContext("2d"));
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let loading, frameId, selected = 0;

async function loadClips() {
  const manifest = await (await fetch("assets/animations.json")).json();
  const images = {};
  await Promise.all(["pistol-e", "pistol-n", "pistol-ne", "bare-s"].map(async id => {
    const name = id + "-generated";
    const image = new Image();
    image.src = "assets/" + (manifest.atlases[name] ?? name + ".webp");
    await image.decode();
    images[id] = { image, timeline: manifest.clips[name], muzzle: manifest.muzzles[name] };
  }));
  return { ...manifest, images };
}

function draw(ctx, clips, action, time) {
  const { images, columns, cell } = clips;
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, 480, 280);
  function turtle(id, x, y, size) {
    const { image, timeline, muzzle } = images[id];
    const phase = time % 800 / 800 * timeline.at(-1)[0];
    const frame = timeline.find(([end]) => phase < end)[1];
    ctx.drawImage(image, frame % columns * cell, Math.floor(frame / columns) * cell,
      cell, cell, x - size / 2, y - size / 2, size, size);
    return muzzle && muzzlePoint(x, y, size, 1, 0, muzzle[frame], cell);
  }
  const up = !action && time >= 2000;
  const x = action ? 257 - time * .038 : 117 + Math.min(time, 2000) * .063;
  const y = action ? 184 : 181 - Math.max(0, time - 2000) * .043;
  const angle = action ? -.64 + .14 * Math.sin(time * Math.PI / 2000) : up ? -Math.PI / 2 : 0;
  const [mx, my] = turtle(action ? "pistol-ne" : up ? "pistol-n" : "pistol-e", x, y, 150);
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const distance = action ? 139 : up ? my : 480 - mx;
  if (action) {
    const tx = mx + dx * distance, ty = my + dy * distance;
    turtle("bare-s", tx, ty, 91);
    ctx.strokeStyle = "#b7391a";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(tx, ty, 32, 0, Math.PI * 2);
    for (const sign of [-1, 1]) {
      ctx.moveTo(tx + 24 * sign, ty);
      ctx.lineTo(tx + 41 * sign, ty);
      ctx.moveTo(tx, ty + 24 * sign);
      ctx.lineTo(tx, ty + 41 * sign);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 8; i += action ? 1 : 2) {
    const moving = i === (action ? 4 : up ? 6 : 0);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(i * Math.PI / 4);
    ctx.fillStyle = moving ? "#17644a" : "#79563373";
    ctx.beginPath();
    ctx.moveTo(63, -3);
    ctx.lineTo(76, -3);
    ctx.lineTo(76, -9);
    ctx.lineTo(90, 0);
    ctx.lineTo(76, 9);
    ctx.lineTo(76, 3);
    ctx.lineTo(63, 3);
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.moveTo(mx, my);
  ctx.lineTo(mx + dx * distance, my + dy * distance);
  ctx.strokeStyle = "#b5532488";
  ctx.setLineDash([5, 6]);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
  const travel = (time % 500) / 500 * distance;
  ctx.beginPath();
  ctx.arc(mx + dx * travel, my + dy * travel, 6, 0, Math.PI * 2);
  ctx.fillStyle = "#ffca48";
  ctx.fill();
  ctx.strokeStyle = "#933812";
  ctx.stroke();
}

change.onclick = async () => {
  picker.showModal();
  cards[selected].focus({ preventScroll: true });
  loading ??= loadClips();
  const clips = await loading;
  cancelAnimationFrame(frameId);
  const start = performance.now();
  function animate(now) {
    if (!picker.open) return;
    const time = reduced.matches ? 1220 : (now - start) % 4000;
    contexts.forEach((ctx, i) => draw(ctx, clips, i === 1, time));
    if (!reduced.matches) frameId = requestAnimationFrame(animate);
  }
  animate(start);
};
picker.oncancel = event => {
  if (!change.dataset.chosen) event.preventDefault();
};
cards.forEach((card, i) => {
  card.onclick = () => {
    selected = i;
    controls.select(i === 1);
    change.dataset.chosen = "yes";
    picker.setAttribute("closedby", "any");
    change.textContent = controls.title + " · Změnit";
    document.querySelector("#match h2").textContent = controls.title;
    picker.close();
    document.querySelector("#local-game").focus({ preventScroll: true });
  };
});
