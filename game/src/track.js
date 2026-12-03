// Track geometry: smooths a track's control points into a dense centreline
// and answers the two questions the race lives on — "where on the lap is
// this point?" and "how far off the road is it?"
//
// The centreline is a closed Catmull-Rom spline sampled every few world units.
// Every sample knows its arc position (0..1 of a lap), its heading and the
// curvature ahead, which is what the AI reads to decide when to brake.

import { ROAD_HALF_WIDTH } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed spline so consecutive samples sit about `step` apart.
export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(4, Math.round(segLen / 14));
    for (let s = 0; s < steps; s++) {
      samples.push(catmullRom(p0, p1, p2, p3, s / steps));
    }
  }
  // Arc lengths, headings and curvature per sample.
  const m = samples.length;
  let total = 0;
  const arc = new Array(m);
  for (let i = 0; i < m; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % m];
    arc[i] = total;
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const points = samples.map((p, i) => {
    const next = samples[(i + 1) % m];
    const prev = samples[(i - 1 + m) % m];
    const heading = Math.atan2(next[1] - prev[1], next[0] - prev[0]);
    const ahead = samples[(i + 14) % m];
    const headingAhead = Math.atan2(ahead[1] - p[1], ahead[0] - p[0]);
    let turn = headingAhead - heading;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    return { x: p[0], y: p[1], arc: arc[i] / total, heading, turn };
  });
  // Track bounds for the camera and the minimap.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return {
    def,
    points,
    length: total,
    bounds: { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY },
    halfWidth: ROAD_HALF_WIDTH,
  };
}

// Nearest centreline sample to (x, y). The track is a loop, so the search
// starts from a hint index (the car's last sample) and scans a window around
// it — cheap, and it never jumps the car across the lap.
export function nearestOnTrack(track, x, y, hint) {
  const pts = track.points;
  const m = pts.length;
  const window = 90;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = (((hint + k) % m) + m) % m;
    const p = pts[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const p = pts[best];
  const dx = x - p.x;
  const dy = y - p.y;
  // Signed lateral offset: positive is to the left of the driving direction.
  const nx = -Math.sin(p.heading);
  const ny = Math.cos(p.heading);
  const lateral = dx * nx + dy * ny;
  return {
    index: best,
    progress: p.arc,
    heading: p.heading,
    turnAhead: p.turn,
    lateral,
    distance: Math.sqrt(bestD),
    onRoad: Math.abs(lateral) <= track.halfWidth,
  };
}

// A point on the centreline at lap progress `t` (0..1), plus its heading.
export function pointAt(track, t) {
  const idx = Math.floor((((t % 1) + 1) % 1) * track.points.length) % track.points.length;
  return track.points[idx];
}

// Boost pads are progress intervals on the lap; true when `progress` is on one.
export function onBoostPad(track, progress) {
  for (const [start, len] of track.def.boosts) {
    if (progress >= start && progress <= start + len) return true;
  }
  return false;
}
