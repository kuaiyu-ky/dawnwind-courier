// Dawnwind Courier — shared constants.
// Units are metres, seconds and radians unless a name says otherwise.
// World axes: +x east, +y up, +z north. Heading 0 faces north, positive turns east.

export const STEP = 1 / 60; // fixed simulation step
export const RING_RADIUS = 68;
export const BEST_TIME_KEY = 'dawnwind-courier-best-time';

export const PLANE = {
  start: { x: 0, y: 195, z: -120 },
  startSpeed: 60, // m/s, entry speed equals cruise: no opening surge
  cruiseSpeed: 60,
  boostSpeed: 96,
  brakeSpeed: 34,
  stallSpeed: 30,
  maxBank: 1.02, // ~58 degrees, steadier turns
  maxClimb: 26, // m/s vertical at full pitch input
  hull: 100,
};

// The courier route: twelve gates threaded over the archipelago at dawn.
// Each entry is [x, altitude, z]; the finish gate hangs over the home island.
export const COURSE = [
  [0, 195, 420],
  [220, 228, 960],
  [540, 212, 1470],
  [640, 292, 2070],
  [330, 265, 2620],
  [-170, 215, 3070],
  [-580, 278, 3570],
  [-680, 205, 4220],
  [-330, 325, 4770],
  [240, 255, 5270],
  [580, 212, 5820],
  [190, 245, 6420],
];

// Islands: [x, z, radius, peakHeight, seed, kind].
// kind: 'home' and 'finish' carry a runway, 'lighthouse' a striped tower,
// 'village' a scatter of lit windows, the rest are wild green islets.
export const ISLANDS = [
  [-40, -520, 460, 62, 11, 'home'],
  [430, 180, 300, 95, 23, 'wild'],
  [-520, 620, 360, 130, 37, 'wild'],
  [120, 1180, 260, 70, 41, 'village'],
  [980, 1180, 420, 165, 53, 'wild'],
  [330, 1830, 300, 88, 67, 'lighthouse'],
  [1080, 2260, 380, 150, 71, 'wild'],
  [-80, 2380, 340, 105, 83, 'wild'],
  [760, 2880, 300, 92, 97, 'village'],
  [-560, 2820, 330, 120, 103, 'wild'],
  [-1080, 3380, 430, 175, 109, 'wild'],
  [-240, 3820, 280, 76, 127, 'village'],
  [-1180, 4480, 400, 155, 131, 'wild'],
  [-40, 4420, 320, 98, 139, 'lighthouse'],
  [420, 5020, 340, 112, 149, 'wild'],
  [-620, 5320, 360, 128, 157, 'wild'],
  [1050, 5560, 400, 160, 163, 'wild'],
  [90, 6020, 300, 84, 173, 'village'],
  [190, 6760, 520, 74, 181, 'finish'],
  [-900, 6200, 380, 140, 191, 'wild'],
  [980, 6480, 360, 118, 197, 'wild'],
];

// Warm updrafts curling off sunlit island flanks: [x, z, radius, lift m/s].
export const THERMALS = [
  [430, 260, 190, 9],
  [330, 1900, 180, 10],
  [-560, 2900, 190, 9],
  [-40, 4500, 180, 11],
  [420, 5100, 190, 10],
];

// Grade thresholds for a finished run (seconds, score).
export const GRADES = [
  { grade: 'S', maxTime: 108, minScore: 15000 },
  { grade: 'A', maxTime: 128, minScore: 11000 },
  { grade: 'B', maxTime: 155, minScore: 7500 },
  { grade: 'C', maxTime: Infinity, minScore: 0 },
];
