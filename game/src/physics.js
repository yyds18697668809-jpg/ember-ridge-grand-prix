// Car physics: one arcade step per car per frame. A car has a heading and a
// forward speed; steering turns the heading, the throttle pushes the speed,
// and the road (or the dirt beside it) decides how much of either survives.
//
// Drifting is the handbrake: the car turns harder, keeps sliding sideways for
// a beat and leaves tyre marks — fast through a hairpin, slow if held too long.

import { OFFROAD_SLOWDOWN, BOOST_PAD_SPEED } from './config.js';
import { onBoostPad } from './track.js';

export function makeCar(x, y, angle) {
  return {
    x, y, angle,
    speed: 0,
    slideX: 0, // sideways velocity kept from a drift, decays fast
    slideY: 0,
    drifting: false,
    offRoad: false,
    boosting: false,
    steerVisual: 0, // smoothed steering for the drawn wheels
  };
}

// input: { throttle: 0..1, brake: 0..1, steer: -1..1, drift: boolean }
// trackInfo: the nearestOnTrack() result for this car. Returns nothing;
// the car is stepped in place and its flags are set for particles/audio.
export function stepCar(car, spec, input, trackInfo, track, dt) {
  const onRoad = trackInfo.onRoad;
  car.offRoad = !onRoad;

  // --- longitudinal: throttle, brake, drag, caps -------------------------
  let top = spec.topSpeed;
  if (car.offRoad) top *= OFFROAD_SLOWDOWN;
  const boosting = onBoostPad(track, trackInfo.progress);
  car.boosting = boosting;
  if (boosting) top = Math.max(top, BOOST_PAD_SPEED);

  if (input.throttle > 0) {
    const grip = car.offRoad ? 0.55 : 1;
    car.speed += spec.accel * grip * input.throttle * dt;
  }
  if (input.brake > 0) {
    car.speed -= spec.brake * input.brake * dt;
    if (car.speed < 0) car.speed = 0; // no reversing into the pack
  }
  // Rolling drag grows with speed; off-road drag is much heavier.
  const drag = car.offRoad ? 0.9 : 0.22;
  car.speed -= car.speed * drag * dt;
  if (car.speed > top) car.speed = Math.max(top, car.speed - 900 * dt);
  if (car.speed < 0) car.speed = 0;

  // --- lateral: steering, drift ------------------------------------------
  // Little authority at a standstill, full authority at cruising speed,
  // then easing off as the car gets fast: at 250 km/h a full-lock hold
  // must bend the car through a corner, not spin it into the grass.
  const speedFactor = Math.min(1, car.speed / 220);
  const highSpeedDamp = 1 - 0.45 * Math.min(1, car.speed / spec.topSpeed);
  const wantDrift = input.drift && car.speed > 140;
  car.drifting = wantDrift;
  const turnAuthority = spec.grip * (wantDrift ? 1.65 : 1) * speedFactor * highSpeedDamp;
  car.angle += input.steer * turnAuthority * dt * (car.speed > 4 ? 1 : 0);
  car.steerVisual += (input.steer - car.steerVisual) * Math.min(1, dt * 10);

  // Drift keeps a sideways slide that decays; grip driving kills it.
  if (wantDrift) {
    const slide = car.speed * 0.42;
    car.slideX = Math.sin(car.angle) * -input.steer * slide;
    car.slideY = Math.cos(car.angle) * input.steer * slide;
    car.speed -= 26 * dt; // a drift costs a little speed if held
  } else {
    car.slideX *= Math.max(0, 1 - dt * 6);
    car.slideY *= Math.max(0, 1 - dt * 6);
  }

  // --- integrate -----------------------------------------------------------
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  car.x += (fx * car.speed + car.slideX) * dt;
  car.y += (fy * car.speed + car.slideY) * dt;
}

// Soft push-apart for two cars that overlap: keeps the pack from stacking
// into one sprite and makes contact feel like a nudge, not a wall.
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 46;
  if (d >= min || d === 0) return false;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  // A bump scrubs a little speed off both cars.
  a.speed *= 0.985;
  b.speed *= 0.985;
  return true;
}
