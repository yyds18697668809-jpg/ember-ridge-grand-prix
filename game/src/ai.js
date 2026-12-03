// AI drivers: each one chases a point a little way up the racing line,
// brakes for the corner it can see coming, and wobbles off the perfect line
// by its own amount. Skill scales top speed; a small rubber-band keeps the
// field close for a whole race instead of spreading out by lap two.

import { pointAt } from './track.js';

// Build one AI driver from its config row: a name, a paint job and a skill.
export function makeDriver(def, carSpec) {
  return {
    name: def.name,
    color: def.color,
    skill: def.skill,
    wobble: def.wobble,
    carSpec,
    offset: 0, // lateral offset from the centreline, re-rolled per corner
    offsetTimer: 0,
    targetSpeed: carSpec.topSpeed,
  };
}

// Decide the AI's inputs for this frame. `race` carries the track and the
// car's own track position; `me` is the racer record (car + progress + lap).
export function driveAi(driver, race, me, dt, rng) {
  const track = race.track;
  const look = 0.012 + Math.min(0.02, me.car.speed * 0.00003); // further ahead when faster
  const ahead = pointAt(track, me.progress + look);
  const farAhead = pointAt(track, me.progress + look * 3.2);

  // Re-roll the lateral offset every couple of seconds: the driver picks a
  // slightly different line through each corner.
  driver.offsetTimer -= dt;
  if (driver.offsetTimer <= 0) {
    driver.offsetTimer = 1.5 + rng() * 2;
    driver.offset = (rng() * 2 - 1) * driver.wobble;
  }

  // Aim at the lookahead point, shifted sideways by this driver's offset.
  const nx = -Math.sin(ahead.heading);
  const ny = Math.cos(ahead.heading);
  const tx = ahead.x + nx * driver.offset;
  const ty = ahead.y + ny * driver.offset;
  const wantAngle = Math.atan2(ty - me.car.y, tx - me.car.x);
  let steer = wantAngle - me.car.angle;
  while (steer > Math.PI) steer -= 2 * Math.PI;
  while (steer < -Math.PI) steer += 2 * Math.PI;
  steer = Math.max(-1, Math.min(1, steer * 2.2));

  // Brake for the corner ahead: the sharper the turn coming, the earlier.
  const corner = Math.abs(farAhead.turn);
  let target = driver.carSpec.topSpeed * driver.skill;
  if (corner > 0.25) target *= 0.55;
  else if (corner > 0.12) target *= 0.75;

  // Rubber-band: a driver far behind the leader gets a little extra pace,
  // one far ahead gets a little less — the field stays close all race.
  const gap = race.leaderProgress - me.raceProgress;
  if (gap > 0.06) target *= 1.06;
  if (gap < -0.06) target *= 0.96;

  const throttle = me.car.speed < target ? 1 : 0;
  const brake = me.car.speed > target * 1.08 ? 0.9 : 0;
  return { throttle, brake, steer, drift: false };
}
