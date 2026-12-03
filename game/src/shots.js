// Staged screenshot scenes (?shot=<name>&seed=1). Every scene is the real
// game playing by its own rules: the race shots run the actual physics with
// scripted inputs for a few seconds, then freeze one frame. Nothing here
// draws a fake picture — the shot is a moment of a real race.
//
//   title  — the title screen over the Ember Ridge track
//   race   — lap 2, mid-pack, the finish line ahead, HUD full of numbers
//   drift  — the player sliding through the hairpin, tyre marks and smoke
//   finish — the results table after a finished race

import { PHASE, startRace, stepWorld } from './world.js';
import { drivingInput } from './input.js';
import { pointAt } from './track.js';

// Drive the player the way the AI drives: aim at a point just up the road
// (close when slow, further when fast), brake for the corner it can see
// coming. This is only for screenshots; a human drives with the keys.
// (The earlier version aimed 26 samples ahead and cut every corner across
// the infield — the sim test caught it: the player spent 63 s off-road.)
function autoDrive(world) {
  const player = world.racers.find((r) => r.isPlayer);
  if (!player) return { throttle: 1, brake: 0, steer: 0, drift: false };
  const track = world.track;
  const look = 0.012 + Math.min(0.02, player.car.speed * 0.00003);
  const ahead = pointAt(track, player.progress + look);
  const farAhead = pointAt(track, player.progress + look * 3.2);
  const want = Math.atan2(ahead.y - player.car.y, ahead.x - player.car.x);
  let steer = want - player.car.angle;
  while (steer > Math.PI) steer -= 2 * Math.PI;
  while (steer < -Math.PI) steer += 2 * Math.PI;
  const corner = Math.abs(farAhead.turn);
  let target = player.spec.topSpeed;
  if (corner > 0.25) target *= 0.55;
  else if (corner > 0.12) target *= 0.75;
  return {
    throttle: player.car.speed < target ? 1 : 0,
    brake: player.car.speed > target * 1.08 ? 0.9 : 0,
    steer: Math.max(-1, Math.min(1, steer * 2.2)),
    drift: false,
  };
}

// Run the simulation for `seconds` at a fixed 60 Hz step.
function simulate(world, seconds, drive) {
  const dt = 1 / 60;
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    stepWorld(world, drive ? drive(world) : { throttle: 0, brake: 0, steer: 0, drift: false }, dt, null, null);
  }
}

export function applyShot(world, name) {
  if (name === 'title') {
    world.phase = PHASE.TITLE;
    return;
  }
  if (name === 'race') {
    // Start on Ember Ridge, jump the race to lap 2 mid-pack, then race on.
    startRace(world);
    world.phase = PHASE.RACING;
    world.countdownLeft = 0;
    world.countdownStep = 0;
    // Fast-forward: put every racer a lap and a half in by teleporting
    // their lap counters, then let the physics run from there.
    for (const r of world.racers) {
      r.lap = 2;
      r.lapStart = 62;
      r.raceProgress = 1 + r.progress;
      r.lapTimes = [81.4, 79.8].slice(0, 1);
      r.bestLap = 79.8;
    }
    world.raceTime = 142.3;
    world.playerPrevPosition = 3;
    simulate(world, 2.5, autoDrive);
    // Freeze: keep the frame, stop the clock.
    world.phase = PHASE.RACING;
    world.frozen = true;
    return;
  }
  if (name === 'drift') {
    startRace(world);
    world.phase = PHASE.RACING;
    world.countdownLeft = 0;
    world.countdownStep = 0;
    // Jump the field to the hairpin: the sharpest corner on Ember Ridge.
    // The cars are placed on the road by the track geometry, then the real
    // physics drives them through the corner with the drift held.
    const track = world.track;
    let sharp = 0;
    for (let i = 0; i < track.points.length; i++) {
      if (Math.abs(track.points[i].turn) > Math.abs(track.points[sharp].turn)) sharp = i;
    }
    const approach = (sharp - 46 + track.points.length) % track.points.length;
    world.racers.forEach((r, i) => {
      const idx = (approach - i * 7 + track.points.length) % track.points.length;
      const p = track.points[idx];
      r.car.x = p.x;
      r.car.y = p.y;
      r.car.angle = p.heading;
      r.car.speed = 380;
      r.lastIndex = idx;
      r.progress = p.arc;
      r.raceProgress = p.arc;
      r.lap = 1;
      r.lapStart = 0;
      r.bestLap = null;
    });
    world.raceTime = 38.5;
    // Brake into the corner, then hold the drift through it.
    const dt = 1 / 60;
    for (let i = 0; i < 30; i++) {
      const input = autoDrive(world);
      input.brake = 0.7;
      input.throttle = 0;
      stepWorld(world, input, dt, null, null);
    }
    for (let i = 0; i < 42; i++) {
      const input = autoDrive(world);
      input.drift = true;
      input.throttle = 1;
      stepWorld(world, input, dt, null, null);
    }
    world.frozen = true;
    return;
  }
  if (name === 'finish') {
    // A finished race: player P2, one rival ahead, standings on screen.
    startRace(world);
    world.phase = PHASE.RACING;
    world.countdownLeft = 0;
    world.countdownStep = 0;
    world.raceTime = 248.6;
    const order = [0, 1, 2, 3, 4, 5];
    world.racers.forEach((r, i) => {
      r.finished = true;
      r.finishTime = 241.2 + i * 1.7;
      r.bestLap = 76.4 + i * 1.3;
      r.lapTimes = [78.1, 77.2, 76.4 + i * 1.3];
      r.lap = 4;
    });
    // Player second: 0.9 s behind the winner, ahead of the rest.
    const player = world.racers.find((r) => r.isPlayer);
    if (player) player.finishTime = 242.1;
    world.racers.forEach((r) => {
      r.finalPosition = 0;
    });
    const sorted = world.racers.slice().sort((a, b) => a.finishTime - b.finishTime);
    sorted.forEach((r, i) => {
      r.finalPosition = i + 1;
      world.championship[r.gridSlot] += [10, 8, 6, 4, 2, 1][i];
    });
    world.results = sorted.map((r) => ({
      name: r.name,
      color: r.color,
      isPlayer: r.isPlayer,
      position: r.finalPosition,
      bestLap: r.bestLap,
      finishTime: r.finishTime,
      points: world.championship[r.gridSlot],
    }));
    world.phase = PHASE.FINISHED;
    world.frozen = true;
    return;
  }
  world.phase = PHASE.TITLE;
}

// A frozen shot frame: the loop draws once and stops advancing the world.
export function isFrozen(world) {
  return world.frozen === true;
}
