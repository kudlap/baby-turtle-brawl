const turn = Math.PI * 2;
const portalScale = 1.5;
export const portalRim = { tilt: -.16, depth: .60 };
export const portalRadius = size => size * .202 * portalScale;
export const unit = value => Math.min(1, Math.max(0, value));
export const ease = value => unit(value) ** 2 * (3 - 2 * unit(value));

export function createPortalVfx(canvas) {
  const ctx = canvas.getContext("2d");
  let drawn = false;
  let radius = 30;

  function spark(x, y, size, alpha, angle) {
    if (alpha < .01) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha *= alpha;
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 2);
    glow.addColorStop(0, "#f7deffe0");
    glow.addColorStop(.38, "#a44bdf70");
    glow.addColorStop(1, "#a44bdf00");
    ctx.fillStyle = glow;
    ctx.fillRect(-size * 2, -size * 2, size * 4, size * 4);
    for (const [extent, color] of [[size, "#713591"], [size * .72, "#fff2ff"]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? extent * .28 : extent;
        const a = i * Math.PI / 4;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function vortex({ x, y }, scale, t, alpha) {
    if (alpha < .01) return;
    const r = radius * scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(portalRim.tilt);
    ctx.scale(r, r * portalRim.depth);
    ctx.globalAlpha *= alpha;
    const disk = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.23);
    for (const [at, color] of [
      [0, "#080617"], [.37, "#100923"], [.49, "#422067"], [.66, "#8551bc"],
      [.78, "#472468"], [.81, "#301948"], [.83, "#b581e4a8"], [1, "#935fb900"],
    ]) disk.addColorStop(at, color);
    ctx.fillStyle = disk;
    ctx.fillRect(-1.23, -1.23, 2.46, 2.46);
    ctx.lineCap = "round";
    function arc(distance, start, length, weight, color) {
      ctx.beginPath();
      ctx.arc(0, 0, distance, start, start + length);
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.stroke();
    }
    arc(.98, 0, turn, .024, "#f5dbff");
    arc(1.015, 0, turn, .021, "#593374");
    for (let i = 0; i < 3; i++) {
      const phase = t * 2.6 + i * turn / 3;
      arc(1.08, phase, .88, .021, "#67348f");
      arc(.965, phase + .34, .71, .033, "#fffaff");
      ctx.beginPath();
      for (let j = 0; j <= 36; j++) {
        const q = j / 36;
        const d = .445 + q * .49;
        const angle = phase + 3.65 * q;
        ctx.lineTo(Math.cos(angle) * d, Math.sin(angle) * d);
      }
      ctx.strokeStyle = i === 0 ? "#fff3ffde" : "#dfbaffbf";
      ctx.lineWidth = .022;
      ctx.stroke();
      arc(.55, phase - .24, .69, .015, "#d5a5ff");
    }
    ctx.restore();
  }

  function clear() {
    if (!drawn) return;
    ctx.save();
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    drawn = false;
  }

  return {
    clear,
    resize(width, height, size) {
      const density = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      ctx.setTransform(density, 0, 0, density, 0, 0);
      radius = size * .202;
    },
    opening(center, age, power, gate, reducedMotion, collapse = 0) {
      drawn = true;
      const t = reducedMotion ? .24 : age / 1000;
      const contraction = 1 - .92 * ease((collapse - .24) / .76);
      const fade = 1 - ease((collapse - .38) / .62);
      vortex(center, portalScale * (.37 + .63 * power) * contraction, t, power * fade);
      const orbit = radius * portalScale * (1.1 - .08 * power) * contraction;
      if (power < 1 && gate > 0) {
        ctx.save();
        ctx.globalAlpha = gate * (1 - power) * fade;
        ctx.strokeStyle = "#633284";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 5]);
        ctx.lineDashOffset = -t * 15;
        ctx.beginPath();
        ctx.ellipse(center.x, center.y, orbit, orbit * portalRim.depth, portalRim.tilt, 0, turn);
        ctx.stroke();
        ctx.restore();
      }
      const visibility = gate * fade * (reducedMotion ? .65 : .45 + .55 * Math.cos(t * 3.2) ** 2);
      for (let i = 0; i < 5; i++) {
        const angle = t * 4.2 + i * turn / 5;
        spark(center.x + Math.cos(angle) * orbit, center.y + Math.sin(angle) * orbit * .58,
          radius * (.18 - i * .018), visibility * (1 - i * .12), angle);
      }
    },
    preview(center, fraction, reducedMotion) {
      drawn = true;
      const p = reducedMotion ? .42 : unit(fraction);
      const pulse = Math.sin(Math.PI * p);
      const r = radius * (.86 + .14 * ease(p / .16));
      vortex(center, r / radius, p * .6, .96);
      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      // The leading edge of the gold ring counts down to the next exit.
      const start = -Math.PI / 2;
      for (const [color, width, left] of [
        ["#492060", 4, 1], ["#edccff", 1.5, 1], ["#ffda56", 2.8, reducedMotion ? 1 : 1 - p],
      ]) {
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.15, r * .75, portalRim.tilt, start, start + turn * left);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      }
      for (let i = 0; i < 2; i++) {
        const a = i * Math.PI + p * Math.PI;
        spark(Math.cos(a) * r * 1.28, Math.sin(a) * r * .8, r * .19, .9, a);
      }
      ctx.translate(0, -r * (.22 + .48 * ease(p)));
      for (let i = 0; i < 2; i++) {
        const y = -r * i * .35;
        ctx.beginPath();
        ctx.moveTo(-r * .34, y);
        ctx.lineTo(0, y - r * .27);
        ctx.lineTo(r * .34, y);
        ctx.lineTo(r * .34, y + r * .20);
        ctx.lineTo(0, y - r * .045);
        ctx.lineTo(-r * .34, y + r * .20);
        ctx.closePath();
        ctx.strokeStyle = "#351646";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = i ? "#ffdf63" : "#fffcde";
        ctx.fill();
      }
      ctx.restore();
      if (!reducedMotion) {
        spark(center.x, center.y - r * 1.66, r * .17, pulse, p * 1.2);
      }
    },
    destination(center, t, reducedMotion, progress = 0) {
      drawn = true;
      const motion = reducedMotion ? .28 : t;
      const bloom = ease(progress / .40);
      const fade = 1 - ease((progress - .38) / .62);
      vortex({ x: center.x, y: center.y + radius * .15 * (1 - bloom) },
        .48 + (portalScale - .48) * bloom, motion, (.76 + .24 * bloom) * fade);
      const glint = reducedMotion ? 1 : 1 + .23 * Math.exp(-12 * t);
      spark(center.x, center.y - radius * .23 * (1 - bloom), radius * .39 * glint, 1 - bloom, 0);
      if (reducedMotion || progress <= 0) return;
      const r = radius * portalScale * (.25 + 1.45 * progress);
      const alpha = .84 * ease(progress / .25) * fade;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = "#8033bf";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, r, r * .58, -.16, 0, turn);
      ctx.stroke();
      ctx.restore();
      for (let i = 0; i < 7; i++) {
        const a = i * turn / 7 + .25;
        const length = r * (.82 + (i % 3) * .16);
        spark(center.x + Math.cos(a) * length, center.y + Math.sin(a) * length * .6,
          radius * (.075 + .025 * (i % 3)), alpha, a);
      }
    },
  };
}
