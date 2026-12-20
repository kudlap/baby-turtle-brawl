import { aimVector } from "./pistol-shots.js";

export const contactResolution = 56;

export function readContactPixels(bitmap, cell) {
  const scale = contactResolution / cell;
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

// Single row of unarmed silhouettes in portal-contact.webp.
const maskDirections = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];

export function createBodySamples(atlases, manifest, portalContact) {
  const cache = new Map();
  const { columns, cell, muzzles } = manifest;

  function tile(name, frame) {
    const image = atlases[name].contactPixels;
    const left = frame % columns * contactResolution;
    const top = Math.floor(frame / columns) * contactResolution;
    return (x, y) => ((top + y) * image.width + left + x) * 4;
  }

  return ({ name, frame, direction, grip }) => {
    const key = `${name}:${frame}`;
    if (cache.has(key)) return cache.get(key);
    const pixels = atlases[name].contactPixels.data;
    const pixel = tile(name, frame);
    const maskLeft = maskDirections.indexOf(direction) * contactResolution;
    const muzzle = muzzles[name]?.[frame];
    const [dx, dy] = aimVector(direction);
    const length = Math.hypot(dx, dy);
    const points = [];
    for (let y = 0; y < contactResolution; y++) {
      for (let x = 0; x < contactResolution; x++) {
        const index = pixel(x, y);
        if (pixels[index + 3] < 65) continue;
        const u = (x + .5) / contactResolution;
        const v = (y + .5) / contactResolution;
        // Keep the hand where it extends past the unarmed pose, but ignore the weapon tip.
        const maskIndex = (y * portalContact.width + maskLeft + x) * 4;
        if (grip !== "bare" && muzzle && portalContact.data[maskIndex + 3] < 65) {
          const mx = u - muzzle[0] / cell;
          const my = v - muzzle[1] / cell;
          const behindTip = -(mx * dx + my * dy) / length;
          const across = Math.abs(mx * dy - my * dx) / length;
          const olive = pixels[index + 1] >= pixels[index] * .94 && pixels[index + 1] > pixels[index + 2] * 1.12;
          if (!olive && behindTip > -.07 && behindTip < .23 && across < .14) continue;
        }
        points.push(u, v);
      }
    }
    const result = Float32Array.from(points);
    cache.set(key, result);
    return result;
  };
}
