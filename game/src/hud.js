// HUD text helpers: clocks, counters and the explored-map percentage.
// Kept apart from rendering so the numbers read the same everywhere.
export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${m}:${String(rest).padStart(2, '0')}`;
}

export function formatScore(score) {
  return score.toLocaleString('en-US');
}

export function exploredPercent(level) {
  const total = level.cfg.cols * level.cfg.rows;
  return Math.round((level.explored.size / total) * 100);
}

export function hearts(lives) {
  return '♥'.repeat(Math.max(0, lives)) + '♡'.repeat(Math.max(0, 3 - lives));
}

export function keyPips(found, needed) {
  return '⚿'.repeat(found) + '·'.repeat(Math.max(0, needed - found));
}

export function dashLabel(level, now) {
  return now >= level.dashReadyAt ? 'READY' : '···';
}
