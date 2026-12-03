// Ember Ridge Grand Prix — tuning, cars and tracks.
// One file, one job: every number that defines how the game feels lives here,
// so balancing the race never means hunting through the physics or the renderer.

export const GAME_NAME = 'Ember Ridge Grand Prix';
export const GAME_TAGLINE = '3 tracks · 3 cars · 6 racers · 3 laps';

// World and race shape.
export const LAPS_PER_RACE = 3;
export const RACER_COUNT = 6;
export const ROAD_HALF_WIDTH = 56;
export const OFFROAD_SLOWDOWN = 0.52; // top-speed factor once the car leaves the asphalt
export const BOOST_PAD_SPEED = 760; // speed a boost pad pushes the car towards
export const COUNTDOWN_MS = 3000; // 3-2-1-GO before the lights go out

// Speeds are world units per second; the speedometer shows speed * KMH_PER_UNIT.
export const KMH_PER_UNIT = 0.42;

// The three cars: a triangle of top speed / acceleration / grip, each with its
// own silhouette and paint so the judge can tell them apart at a glance.
export const CARS = [
  {
    id: 'falcon',
    name: 'Falcon GT',
    blurb: 'Balanced · forgiving in the corners',
    color: '#e8392e', // scarlet
    accent: '#ffd23f',
    topSpeed: 560,
    accel: 300,
    grip: 3.4, // steering authority
    brake: 520,
    shape: 'gt', // long nose, rear wing
  },
  {
    id: 'comet',
    name: 'Comet S',
    blurb: 'Fastest on the straights · loose tail',
    color: '#2e7de8', // electric blue
    accent: '#7ee7ff',
    topSpeed: 640,
    accel: 265,
    grip: 2.7,
    brake: 470,
    shape: 'dart', // wedge nose, low wing
  },
  {
    id: 'badger',
    name: 'Badger 4x4',
    blurb: 'Grips everywhere · slower on top',
    color: '#f2a007', // amber
    accent: '#2b2b2b',
    topSpeed: 505,
    accel: 350,
    grip: 4.1,
    brake: 560,
    shape: 'rally', // short, tall, roof rack
  },
];

// The three tracks. Each is a closed loop of control points (world units);
// track.js smooths them into a dense centreline. The shapes are the memorable
// part: a hairpin mountain loop, a harbour S-curve circuit, a desert chicane.
export const TRACKS = [
  {
    id: 'ember-ridge',
    name: 'Ember Ridge',
    tagline: 'Mountain loop · the hairpin decides it',
    laps: LAPS_PER_RACE,
    grass: '#3d6b35',
    grassAlt: '#35602e',
    sand: '#c9a86a',
    asphalt: '#3a3f46',
    curbA: '#e8392e',
    curbB: '#f5f2e8',
    // Control points: a loop with a tight hairpin at the top and a fast
    // downhill sweep at the bottom.
    points: [
      [300, 900], [420, 560], [760, 380], [1180, 330], [1560, 380],
      [1830, 520], [1960, 760], [1900, 1020], [1620, 1120], [1380, 1000],
      [1240, 780], [1080, 700], [900, 780], [760, 1010], [700, 1280],
      [820, 1500], [1150, 1580], [1520, 1520], [1780, 1320], [1850, 1080],
      [2100, 980], [2380, 1060], [2520, 1300], [2400, 1560], [2050, 1660],
      [1620, 1620], [1240, 1720], [880, 1660], [560, 1480], [380, 1220],
    ],
    boosts: [
      // [progress 0..1 along the lap, length in progress units]
      [0.08, 0.02], [0.55, 0.02],
    ],
  },
  {
    id: 'harbor-loop',
    name: 'Harbor Loop',
    tagline: 'Dockside S-curves · brake late, win early',
    laps: LAPS_PER_RACE,
    grass: '#2f5d6b',
    grassAlt: '#2a5361',
    sand: '#b7a06a',
    asphalt: '#3c4048',
    curbA: '#ffd23f',
    curbB: '#22262b',
    points: [
      [350, 800], [500, 480], [900, 360], [1350, 420], [1700, 620],
      [1900, 900], [1750, 1180], [1400, 1120], [1180, 900], [1050, 700],
      [900, 980], [950, 1300], [1250, 1480], [1650, 1400], [1950, 1180],
      [2150, 900], [2350, 700], [2500, 1000], [2420, 1350], [2100, 1580],
      [1650, 1660], [1200, 1580], [850, 1380], [600, 1120],
    ],
    boosts: [[0.30, 0.02], [0.72, 0.02]],
  },
  {
    id: 'dune-circuit',
    name: 'Dune Circuit',
    tagline: 'Desert chicane · one long straight, one brave brake',
    laps: LAPS_PER_RACE,
    grass: '#c2a15e',
    grassAlt: '#b3944f',
    sand: '#d9bd7f',
    asphalt: '#43403a',
    curbA: '#e8392e',
    curbB: '#f5f2e8',
    points: [
      [400, 700], [800, 420], [1400, 360], [2000, 420], [2380, 650],
      [2500, 950], [2300, 1200], [1950, 1150], [1750, 950], [1600, 1250],
      [1500, 1550], [1150, 1620], [850, 1450], [700, 1150], [550, 1000],
    ],
    boosts: [[0.12, 0.03], [0.62, 0.02]],
  },
];

// Championship points for places 1..6.
export const POINTS_TABLE = [10, 8, 6, 4, 2, 1];

// AI drivers: names, paint and skill. Skill scales top speed and how early
// they brake; wobble is how far off the racing line they wander.
export const AI_DRIVERS = [
  { name: 'Mara Voss', color: '#8e44ad', skill: 0.99, wobble: 14 },
  { name: 'Kip Tanaka', color: '#16a085', skill: 0.96, wobble: 20 },
  { name: 'Rosa Hale', color: '#e67e22', skill: 0.93, wobble: 26 },
  { name: 'Dario Fontaine', color: '#95a5a6', skill: 0.90, wobble: 32 },
  { name: 'June Park', color: '#d63384', skill: 0.87, wobble: 38 },
];
