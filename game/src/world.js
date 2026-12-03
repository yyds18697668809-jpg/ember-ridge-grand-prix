// Race state: the state machine (menu → countdown → racing → finished),
// the grid, lap counting, timing, positions and the championship table.
// Physics lives in physics.js, drivers in ai.js — this file only decides
// what phase the race is in and who is where.

import { CARS, TRACKS, LAPS_PER_RACE, RACER_COUNT, POINTS_TABLE, AI_DRIVERS, COUNTDOWN_MS, KMH_PER_UNIT } from './config.js';
import { buildTrack, nearestOnTrack, pointAt } from './track.js';
import { makeCar, stepCar, separateCars } from './physics.js';
import { makeDriver, driveAi } from './ai.js';
import { makeRng, shuffle } from './random.js';
import { makeParticles, stepParticles, addSmoke, addTyreMark, addSparks, addText } from './particles.js';

export const PHASE = {
  TITLE: 'title',
  CAR_SELECT: 'car-select',
  TRACK_SELECT: 'track-select',
  COUNTDOWN: 'countdown',
  RACING: 'racing',
  FINISHED: 'finished',
};

export function makeWorld(seed) {
  const rng = makeRng(seed || 20261203);
  return {
    rng,
    phase: PHASE.TITLE,
    trackIndex: 0,
    carIndex: 0,
    track: buildTrack(TRACKS[0]),
    racers: [], // {car, spec, name, color, isPlayer, driver, lap, progress, raceProgress, lastIndex, lapStart, lapTimes, bestLap, finished, finishTime, checkpoints}
    particles: makeParticles(),
    raceTime: 0,
    countdownLeft: COUNTDOWN_MS,
    countdownStep: 3,
    message: '',
    messageTimer: 0,
    championship: [0, 0, 0, 0, 0, 0], // points per grid slot, kept across tracks
    raceNumber: 1, // 1..3 across the championship
    results: null, // standings at the end of a race
    wrongWayTimer: 0,
    playerPrevPosition: 1,
    muted: false,
  };
}

export function selectTrack(world, index) {
  world.trackIndex = index;
  world.track = buildTrack(TRACKS[index]);
}

export function selectCar(world, index) {
  world.carIndex = index;
}

// Line the six racers up on the grid behind the start line, player included.
export function startRace(world) {
  const rng = world.rng;
  const track = world.track;
  const carSpec = CARS[world.carIndex];
  // Grid order: shuffled, player starts mid-pack so there is racing to do.
  const order = shuffle(rng, [0, 1, 2, 3, 4, 5]);
  const playerSlot = order.indexOf(0);
  // Player in the middle of the grid regardless of the shuffle.
  order.splice(playerSlot, 1);
  order.splice(2, 0, 0);
  const aiDefs = AI_DRIVERS.slice();
  const racers = [];
  let aiCount = 0;
  for (let slot = 0; slot < RACER_COUNT; slot++) {
    const who = order[slot];
    const isPlayer = who === 0;
    const spec = isPlayer ? carSpec : CARS[slot % CARS.length];
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const back = 0.004 + row * 0.006; // progress behind the line
    const start = pointAt(track, 1 - back);
    const nx = -Math.sin(start.heading);
    const ny = Math.cos(start.heading);
    const car = makeCar(
      start.x + nx * side * 26,
      start.y + ny * side * 26,
      start.heading,
    );
    const driver = isPlayer ? null : makeDriver(aiDefs[aiCount++ % aiDefs.length], spec);
    racers.push({
      car,
      spec,
      name: isPlayer ? 'YOU' : (driver ? driver.name : 'Rival'),
      color: isPlayer ? spec.color : (driver ? driver.color : '#888888'),
      isPlayer,
      driver,
      lap: 1,
      progress: 1 - back,
      raceProgress: -back,
      lastIndex: 0,
      lapStart: 0,
      lapTimes: [],
      bestLap: null,
      finished: false,
      finishTime: null,
      checkpoints: 0, // how many quarter-lap gates passed this lap
      gridSlot: slot,
    });
  }
  world.racers = racers;
  world.particles = makeParticles();
  world.raceTime = 0;
  world.countdownLeft = COUNTDOWN_MS;
  world.countdownStep = 3;
  world.phase = PHASE.COUNTDOWN;
  world.message = '';
  world.results = null;
  world.leaderProgress = 0;
  world.playerPrevPosition = racers.find((r) => r.isPlayer).gridSlot + 1;
}

// One simulation step. `playerInput` is the driving input; `audio` gets
// beeps for the countdown and the finish. Returns events the renderer
// and the audio layer consume (overtakes, boosts, finish).
export function stepWorld(world, playerInput, dt, audio, beepFn) {
  if (world.phase === PHASE.COUNTDOWN) {
    const prev = world.countdownStep;
    world.countdownLeft -= dt * 1000;
    world.countdownStep = Math.max(0, Math.ceil(world.countdownLeft / 1000));
    if (world.countdownStep !== prev && beepFn) beepFn(world.countdownStep);
    if (world.countdownLeft <= 0) {
      world.phase = PHASE.RACING;
      if (beepFn) beepFn(0);
    }
    return [];
  }
  if (world.phase !== PHASE.RACING) return [];

  world.raceTime += dt;
  const events = [];
  const track = world.track;

  // Leader's race progress drives the AI rubber-band.
  let leader = 0;
  for (const r of world.racers) leader = Math.max(leader, r.raceProgress);
  world.leaderProgress = leader;

  for (const r of world.racers) {
    if (r.finished) continue;
    const info = nearestOnTrack(track, r.car.x, r.car.y, r.lastIndex);
    r.lastIndex = info.index;
    const input = r.isPlayer
      ? playerInput
      : driveAi(r.driver, world, r, dt, world.rng);
    const prevX = r.car.x;
    const prevY = r.car.y;
    stepCar(r.car, r.spec, input, info, track, dt);

    // Lap progress: quarter-lap gates, then the line. A lap only counts
    // after all four gates, so cutting a corner cannot fake a lap.
    const prevProgress = r.progress;
    r.progress = info.progress;
    const gate = Math.floor(info.progress * 4);
    if (gate > r.checkpoints && info.progress < 0.95) r.checkpoints = gate;
    if (prevProgress > 0.9 && info.progress < 0.1 && r.checkpoints >= 3) {
      r.lap += 1;
      r.checkpoints = 0;
      const lapTime = world.raceTime - r.lapStart;
      r.lapStart = world.raceTime;
      r.lapTimes.push(lapTime);
      if (r.bestLap === null || lapTime < r.bestLap) r.bestLap = lapTime;
      if (r.isPlayer) {
        if (r.lap > LAPS_PER_RACE) {
          finishRacer(world, r, events);
        } else if (r.lap === LAPS_PER_RACE) {
          setMessage(world, 'FINAL LAP', 2.2);
        } else {
          setMessage(world, `LAP ${r.lap}`, 1.4);
        }
      } else if (r.lap > LAPS_PER_RACE) {
        finishRacer(world, r, events);
      }
    }
    r.raceProgress = (r.lap - 1) + info.progress;

    // Wrong way: moving while lap progress falls.
    if (r.isPlayer) {
      const moved = Math.hypot(r.car.x - prevX, r.car.y - prevY);
      if (moved > 2 && info.progress < prevProgress - 0.002) {
        world.wrongWayTimer += dt;
        if (world.wrongWayTimer > 0.8) setMessage(world, 'WRONG WAY!', 0.6);
      } else {
        world.wrongWayTimer = Math.max(0, world.wrongWayTimer - dt * 2);
      }
    }

    // Particles: drift marks and smoke, off-road dust, boost sparks.
    // Smoke only while the car is actually moving, so puffs never stack
    // into one blob where a car sits still.
    const p = world.particles;
    if (r.car.drifting && r.car.speed > 200) {
      const bx = r.car.x - Math.cos(r.car.angle) * 18;
      const by = r.car.y - Math.sin(r.car.angle) * 18;
      addTyreMark(p, bx, by, bx + (Math.random() - 0.5) * 4, by + (Math.random() - 0.5) * 4);
      addSmoke(p, bx, by, 'rgba(210,210,210,0.45)', 6);
    }
    if (r.car.offRoad && r.car.speed > 200) {
      addSmoke(p, r.car.x, r.car.y, 'rgba(190,160,110,0.4)', 7);
    }
    if (r.car.boosting) {
      addSparks(p, r.car.x - Math.cos(r.car.angle) * 20, r.car.y - Math.sin(r.car.angle) * 20, 1);
      if (r.isPlayer && !r.boostAnnounced) {
        r.boostAnnounced = true;
        addText(p, r.car.x, r.car.y - 40, '+BOOST', '#7ee7ff');
        events.push({ type: 'boost' });
      }
    } else {
      r.boostAnnounced = false;
    }
  }

  // Car-to-car contact.
  for (let i = 0; i < world.racers.length; i++) {
    for (let j = i + 1; j < world.racers.length; j++) {
      const a = world.racers[i];
      const b = world.racers[j];
      if (!a.finished && !b.finished && separateCars(a.car, b.car)) {
        if ((a.isPlayer || b.isPlayer) && Math.random() < 0.3) {
          const px = (a.car.x + b.car.x) / 2;
          const py = (a.car.y + b.car.y) / 2;
          addSparks(world.particles, px, py, 4);
        }
      }
    }
  }

  // Positions, this frame.
  const order = world.racers.slice().sort((a, b) => b.raceProgress - a.raceProgress);
  order.forEach((r, i) => { r.position = i + 1; });
  const player = world.racers.find((r) => r.isPlayer);
  if (player.position < world.playerPrevPosition) {
    addText(world.particles, player.car.x, player.car.y - 46, `P${player.position}!`, '#ffd23f');
    events.push({ type: 'overtake', position: player.position });
  }
  world.playerPrevPosition = player.position;

  // Everyone finished (or the player finished and the field is done) ends it.
  if (player.finished && world.racers.every((r) => r.finished || world.raceTime - (r.finishTime || 0) > 0)) {
    const unfinished = world.racers.filter((r) => !r.finished);
    if (unfinished.length === 0 || world.raceTime > (player.finishTime || 0) + 12) {
      endRace(world);
    }
  }
  if (world.messageTimer > 0) world.messageTimer -= dt;
  stepParticles(world.particles, dt);
  return events;
}

function finishRacer(world, r, events) {
  r.finished = true;
  r.finishTime = world.raceTime;
  if (r.isPlayer) {
    setMessage(world, 'FINISH!', 2.5);
    events.push({ type: 'finish' });
  }
}

function setMessage(world, text, seconds) {
  world.message = text;
  world.messageTimer = seconds;
}

// Standings, points and the championship table at the end of a race.
function endRace(world) {
  const order = world.racers.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.raceProgress - a.raceProgress;
  });
  order.forEach((r, i) => {
    r.finalPosition = i + 1;
    world.championship[r.gridSlot] += POINTS_TABLE[i];
  });
  world.results = order.map((r) => ({
    name: r.name,
    color: r.color,
    isPlayer: r.isPlayer,
    position: r.finalPosition,
    bestLap: r.bestLap,
    finishTime: r.finishTime,
    points: world.championship[r.gridSlot],
  }));
  world.phase = PHASE.FINISHED;
}

export function playerSpeedKmh(world) {
  const player = world.racers.find((r) => r.isPlayer);
  if (!player) return 0;
  return Math.round(player.car.speed * KMH_PER_UNIT);
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function nextTrack(world) {
  world.raceNumber += 1;
  selectTrack(world, (world.trackIndex + 1) % TRACKS.length);
  startRace(world);
}
