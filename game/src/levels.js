// The five descents of the Lantern Labyrinth. Each level is larger, darker
// and better guarded than the last, so the difficulty has a visible reason:
// more keys to hunt, more wardens on patrol, more spike traps, less light.
export const LEVELS = [
  {
    name: 'The Ember Gate', cols: 13, rows: 9, keys: 1, gems: 6,
    wardens: 1, traps: 3, timeLimit: 150, light: 3.6, breakers: 1,
    braid: 0.16, wardenSpeed: 0.55,
  },
  {
    name: 'Candle Vaults', cols: 15, rows: 10, keys: 1, gems: 8,
    wardens: 2, traps: 5, timeLimit: 170, light: 3.3, breakers: 1,
    braid: 0.13, wardenSpeed: 0.62,
  },
  {
    name: 'The Drowned Stair', cols: 17, rows: 11, keys: 2, gems: 10,
    wardens: 2, traps: 8, timeLimit: 200, light: 3.0, breakers: 2,
    braid: 0.11, wardenSpeed: 0.7,
  },
  {
    name: 'Warden\'s Gallery', cols: 19, rows: 12, keys: 2, gems: 12,
    wardens: 3, traps: 11, timeLimit: 230, light: 2.8, breakers: 2,
    braid: 0.09, wardenSpeed: 0.78,
  },
  {
    name: 'Heart of the Labyrinth', cols: 21, rows: 13, keys: 3, gems: 14,
    wardens: 4, traps: 14, timeLimit: 270, light: 2.6, breakers: 3,
    braid: 0.08, wardenSpeed: 0.86,
  },
];

export function levelConfig(index) {
  return LEVELS[Math.min(index, LEVELS.length - 1)];
}

export function levelTitle(index) {
  const cfg = levelConfig(index);
  return `Level ${index + 1} · ${cfg.name}`;
}
