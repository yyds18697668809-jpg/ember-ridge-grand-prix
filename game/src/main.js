// Ember Ridge Grand Prix — boot and the main loop.
// One file, one job: own the canvas, own the frame, and hand each phase of
// the game (menus, countdown, racing, results) to the module that runs it.

import { GAME_NAME } from './config.js';
import { makeWorld, PHASE, startRace, stepWorld, selectTrack, selectCar, nextTrack } from './world.js';
import { makeInput, attachInput, drivingInput, wasPressed, clickedIn, endFrame } from './input.js';
import { makeView, drawFrame } from './render.js';
import { makeAudio, ensureAudio, updateAudio, countdownBeeps, finishFanfare, toggleMute } from './audio.js';
import { applyShot, isFrozen } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function resize() {
  canvas.width = 1280;
  canvas.height = 720;
}
resize();

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261203);
const shot = params.get('shot');

const world = makeWorld(seed);
const input = makeInput();
const view = makeView();
const audio = makeAudio();
attachInput(input, canvas, () => ensureAudio(audio));

if (shot) {
  applyShot(world, shot);
  drawFrame(ctx, world, view, input);
  window.__shotReady = true;
} else {
  let last = performance.now();
  let shotReadyAnnounced = false;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    const hit = drawFrame(ctx, world, view, input);
    handleClicks(hit);
    endFrame(input);
    if (!shotReadyAnnounced) {
      window.__shotReady = true;
      shotReadyAnnounced = true;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function update(dt) {
  const player = world.racers.find((r) => r.isPlayer);
  // Global keys.
  if (wasPressed(input, 'mute')) {
    world.muted = toggleMute(audio);
  }
  if (world.phase === PHASE.TITLE) {
    if (wasPressed(input, 'enter')) world.phase = PHASE.CAR_SELECT;
    return;
  }
  if (world.phase === PHASE.CAR_SELECT) {
    if (wasPressed(input, 'left')) selectCar(world, (world.carIndex + 2) % 3);
    if (wasPressed(input, 'right')) selectCar(world, (world.carIndex + 1) % 3);
    if (wasPressed(input, 'enter')) world.phase = PHASE.TRACK_SELECT;
    if (wasPressed(input, 'escape')) world.phase = PHASE.TITLE;
    return;
  }
  if (world.phase === PHASE.TRACK_SELECT) {
    if (wasPressed(input, 'left')) selectTrack(world, (world.trackIndex + 2) % 3);
    if (wasPressed(input, 'right')) selectTrack(world, (world.trackIndex + 1) % 3);
    if (wasPressed(input, 'enter')) startRace(world);
    if (wasPressed(input, 'escape')) world.phase = PHASE.CAR_SELECT;
    return;
  }
  if (world.phase === PHASE.COUNTDOWN || world.phase === PHASE.RACING) {
    if (wasPressed(input, 'pause')) {
      world.paused = !world.paused;
    }
    if (wasPressed(input, 'restart')) {
      startRace(world);
      return;
    }
    if (world.paused) return;
    const events = stepWorld(world, drivingInput(input), dt, audio, (step) => countdownBeeps(audio, step));
    for (const e of events) {
      if (e.type === 'finish') finishFanfare(audio);
    }
    if (player) updateAudio(audio, player.car.speed, player.spec.topSpeed, player.car.drifting, world.phase === PHASE.RACING);
    return;
  }
  if (world.phase === PHASE.FINISHED) {
    if (wasPressed(input, 'enter')) {
      if (world.raceNumber < 3) nextTrack(world);
      else startRace(world);
    }
    return;
  }
}

function handleClicks(hit) {
  if (!hit) return;
  if (world.phase === PHASE.TITLE && hit.start) {
    if (clickedIn(input, hit.start.x, hit.start.y, hit.start.w, hit.start.h)) {
      world.phase = PHASE.CAR_SELECT;
    }
    return;
  }
  if ((world.phase === PHASE.CAR_SELECT || world.phase === PHASE.TRACK_SELECT) && hit.cards) {
    for (const c of hit.cards) {
      if (clickedIn(input, c.x, c.y, c.w, c.h)) {
        if (world.phase === PHASE.CAR_SELECT) {
          selectCar(world, c.index);
          world.phase = PHASE.TRACK_SELECT;
        } else {
          selectTrack(world, c.index);
          startRace(world);
        }
        return;
      }
    }
    return;
  }
  if (world.phase === PHASE.FINISHED && hit.next && hit.change) {
    if (clickedIn(input, hit.next.x, hit.next.y, hit.next.w, hit.next.h)) {
      if (world.raceNumber < 3) nextTrack(world);
      else startRace(world);
      return;
    }
    if (clickedIn(input, hit.change.x, hit.change.y, hit.change.w, hit.change.h)) {
      world.phase = PHASE.CAR_SELECT;
    }
  }
}

document.title = GAME_NAME;
