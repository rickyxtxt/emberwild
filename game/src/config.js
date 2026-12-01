// EMBERWILD tuning: every number and colour the game runs on, in one place.
// The view is a fixed 1280x800 logical canvas; the world is a larger island the camera crosses.

export const VIEW = { width: 1280, height: 800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The island: 2400x1800 world units, laid out in 40-unit tiles. */
export const WORLD = { width: 2400, height: 1800, tile: 40 };

/** Seconds in one full day-night cycle. */
export const DAY_LENGTH = 190;

/** Time of day is 0..1, where 0 is 06:00. The phases of one cycle. */
export const PHASE = {
  duskStart: 0.44,
  nightStart: 0.57,
  dawnStart: 0.93,
};

export const PLAYER = {
  radius: 15,
  speed: 178,
  maxHealth: 100,
  maxHunger: 100,
  startHunger: 92,
  reach: 74,
  swingTime: 0.2,
  swingCooldown: 0.34,
  swingDamage: 34,
  invulnerable: 0.7,
};

export const NEEDS = {
  /** Hunger points lost per second: a full belly lasts about three in-game days. */
  hungerDrain: 0.42,
  /** Health lost per second while hunger sits at zero. */
  starveDamage: 2.4,
  /** Health regained per second beside a fire with a fed belly. */
  restHeal: 1.6,
  berryRestore: 16,
  mealRestore: 46,
};

export const GATHER = {
  treeHits: 3,
  treeWoodPerHit: 1,
  rockHits: 4,
  rockStonePerHit: 1,
  bushBerries: 2,
  treeRegrow: 110,
  bushRegrow: 55,
};

export const BUILD = {
  fireWood: 5,
  fireStone: 3,
  wallWood: 4,
  wallHealth: 70,
  fireRadius: 13,
  wallRadius: 20,
  /** How far ahead of the player a structure is placed, toward the aim. */
  placeDistance: 52,
  /** Beasts will not willingly step this close to a lit campfire. */
  fireWard: 168,
  fireLight: 215,
};

export const BEAST = {
  radius: 17,
  maxHealth: 64,
  speedDay: 96,
  speedNight: 126,
  sightDay: 250,
  sightNight: 360,
  biteRange: 34,
  biteDamage: 11,
  biteCooldown: 0.95,
  damage: 34,
  /** Beasts kept alive at once: a couple by day, a bolder pack by night. */
  dayCount: 2,
  nightCount: 5,
  maxCount: 9,
};

export const PALETTE = {
  waterDeep: '#175d6e',
  waterShallow: '#2b8295',
  sand: '#e3cf9e',
  sandDark: '#d3ba82',
  grass: '#5da24e',
  grassDark: '#4c8a41',
  grassLight: '#71b25f',
  pineDark: '#2c5d33',
  pine: '#38743f',
  pineLight: '#4c8f4f',
  trunk: '#6d4a2f',
  rock: '#8d9299',
  rockDark: '#6f747b',
  berry: '#c93b57',
  night: '#0a1030',
  dusk: '#ff9a3c',
  fireCore: '#ffd23e',
  fireMid: '#ff8b2d',
  fireEdge: '#e2541e',
  ember: '#ffab4a',
  wolf: '#3a3f4a',
  wolfDark: '#2b2f38',
  cloak: '#1f7a72',
  cloakDark: '#175e57',
  skin: '#eec39a',
  panel: 'rgba(16, 22, 18, 0.72)',
  panelEdge: 'rgba(255, 236, 190, 0.25)',
  text: '#f5efdd',
  muted: '#cbbf9f',
  health: '#e5484d',
  healthDark: '#8f2328',
  hunger: '#f0a832',
  hungerDark: '#9c6a1d',
};

export const FONT = 'Georgia, "Times New Roman", serif';
export const FONT_UI = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best days-survived count is kept between visits (this browser only). */
export const BEST_KEY = 'emberwild.best';
