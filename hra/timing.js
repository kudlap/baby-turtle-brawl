export const stepMs = 1000 / 60;

// Bound catch-up after a stall. Never integrate a single oversized physics step.
export function simulationClock() {
  let anchor, tick;
  return {
    reset(now) {
      anchor = now;
      tick = -1;
    },
    advance(now, step) {
      const elapsed = Math.max(0, (now - anchor) / stepMs);
      const target = Math.floor(elapsed + 1e-7);
      // Repay up to half a second of debt over several paints. After a
      // suspended tab, discard older debt rather than freezing on return.
      tick = Math.max(tick, target - 30);
      const end = Math.min(tick + 8, target);
      while (tick < end) {
        ++tick;
        step(anchor + tick * stepMs, tick, end - tick);
      }
      return Math.max(0, Math.min(1, elapsed - tick));
    },
  };
}

// A short playback queue absorbs variation in arrival time. Estimate the offset
// between independent clocks from the fastest packets, never from system dates.
export function playbackQueue() {
  const frames = [];
  let offset, delay, cursor, lastDraw, lastArrival;
  function reset() {
    frames.length = 0;
    offset = delay = cursor = lastDraw = lastArrival = undefined;
  }
  function push(packet, arrival) {
    // Older hosts do not carry simulation ticks. Keep their direct rendering.
    if (!Number.isSafeInteger(packet.tick) || packet.tick < 0) {
      reset();
      frames.push({ packet, time: arrival });
      return;
    }
    const time = packet.tick * stepMs;
    const newest = frames.at(-1);
    if (newest && time <= newest.time) return;
    if (newest && (time - newest.time > 250 || arrival - lastArrival > 250)) reset();
    const transit = arrival - time;
    const base = (packet.stride === 1 ? 1 : 2) * stepMs + 6;
    offset = Math.min(transit, (offset ?? transit) + .05);
    // Raise the cushion promptly when packets arrive late, then reduce slowly.
    delay = Math.min(100, Math.max(base + transit - offset, (delay ?? base) - .4));
    lastArrival = arrival;
    frames.push({packet, time});
    if (frames.length > 12) frames.shift();
  }
  function sample(now) {
    if (!frames.length) return null;
    const latest = frames.at(-1);
    if (offset === undefined) return { packet: frames.shift().packet, more: false };
    const dt = Math.max(0, now - (lastDraw ?? now));
    lastDraw = now;
    const target = now - offset - delay;
    // Slew instead of jumping backwards when the desired buffer changes.
    if (cursor === undefined || Math.abs(target - cursor) > 160) cursor = target;
    else cursor += Math.max(dt * .88, Math.min(dt * 1.12, target - cursor));
    cursor = Math.min(cursor, latest.time);
    while (frames.length > 1 && frames[1].time <= cursor) frames.shift();
    const [a, b] = frames;
    const mix = b ? Math.max(0, (cursor - a.time) / (b.time - a.time)) : 0;
    return {packet: a.packet, next: b?.packet, mix, more: !!b};
  }
  return { push, sample, reset, get length() { return frames.length; } };
}

export function interpolateActor(sprite, other, mix, ticks) {
  if (!other || !mix || (sprite.name === "knockout") !== (other.name === "knockout")) return sprite;
  const dx = other.x - sprite.x, dy = other.y - sprite.y;
  // Normal movement, including a dash, is under 8 px per tick.
  if (Math.hypot(dx, dy) > Math.min(70, 10 * ticks + 3)) return sprite;
  return {...sprite, x: sprite.x + dx * mix, y: sprite.y + dy * mix};
}

export function interpolateShots([active, events], next, mix) {
  if (!next || !mix || !active.length) return [active, events];
  const targets = new Map(next[0].map(row => [row[0], row]));
  return [active.map(row => {
    const b = targets.get(row[0]);
    if (!b || b[6] !== row[6] || b[7] !== row[7] ||
        Math.hypot(b[2] - row[2], b[3] - row[3]) > b[5] - row[5] + 1) return row;
    const result = row.slice();
    for (let i = 2; i <= 5; i++) result[i] += (b[i] - row[i]) * mix;
    return result;
  }), events];
}
