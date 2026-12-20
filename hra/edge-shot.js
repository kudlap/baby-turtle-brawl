const maxReflections = 5;

function edgeTime(position, velocity, limit) {
  if (!velocity) return Infinity;
  return ((velocity > 0 ? limit : 0) - position) / velocity;
}

export function advanceEdgeShot(shot, seconds, width, height, hit, flash) {
  const speed = Math.hypot(shot.vx, shot.vy);
  if (shot.edgeMode === "wrap") {
    shot.limit ??= 2 * speed * Math.min(width / Math.abs(shot.vx), height / Math.abs(shot.vy));
    seconds = Math.min(seconds, (shot.limit - shot.distance) / speed);
  }
  shot.x = Math.min(width, Math.max(0, shot.x));
  shot.y = Math.min(height, Math.max(0, shot.y));
  while (seconds > 1e-8) {
    const tx = edgeTime(shot.x, shot.vx, width);
    const ty = edgeTime(shot.y, shot.vy, height);
    const edge = Math.min(tx, ty);
    const dt = Math.min(edge, seconds);
    const x = shot.x + shot.vx * dt;
    const y = shot.y + shot.vy * dt;
    if (hit(shot.x, shot.y, x, y)) return { expired: true };
    const oldDistance = shot.distance;
    shot.distance += dt * speed;
    shot.onTravel?.(oldDistance, x, y);
    shot.x = x;
    shot.y = y;
    seconds -= dt;
    if (shot.limit !== undefined && shot.distance >= shot.limit - 1e-6) return { expired: true };
    if (edge > dt) continue;

    const horizontal = tx - edge < 1e-8;
    const vertical = ty - edge < 1e-8;
    if (shot.edgeMode === "mirror") {
      if (shot.reflections === maxReflections) return { expired: true };
      shot.reflections++;
      if (horizontal) {
        shot.x = shot.vx > 0 ? width : 0;
        shot.vx = -shot.vx;
      }
      if (vertical) {
        shot.y = shot.vy > 0 ? height : 0;
        shot.vy = -shot.vy;
      }
      flash(x, y, "mirror");
    } else {
      flash(x, y, "wrap");
      if (horizontal) shot.x = shot.vx > 0 ? 0 : width;
      if (vertical) shot.y = shot.vy > 0 ? 0 : height;
      flash(shot.x, shot.y, "wrap");
    }
    shot.returning = true;
  }
  return {};
}
