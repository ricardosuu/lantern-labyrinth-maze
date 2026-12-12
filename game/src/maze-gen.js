// Procedural maze generation: seeded RNG, recursive-backtracker carving,
// a little braiding so routes can loop, and BFS helpers for placement,
// guard pathing and the compass.
export const DIRS = [
  { name: 'north', dx: 0, dy: -1 },
  { name: 'east', dx: 1, dy: 0 },
  { name: 'south', dx: 0, dy: 1 },
  { name: 'west', dx: -1, dy: 0 },
];

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function shuffle(list, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// A maze is a cols x rows grid of cells; each cell keeps four wall flags.
export function generateMaze(cols, rows, rng, braidChance = 0.12) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: [true, true, true, true], visited: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);
  const stack = [at(0, 0)];
  stack[0].visited = true;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    DIRS.forEach((d, i) => {
      const n = at(cur.x + d.dx, cur.y + d.dy);
      if (n && !n.visited) options.push({ n, i });
    });
    if (options.length === 0) { stack.pop(); continue; }
    const { n, i } = options[Math.floor(rng() * options.length)];
    cur.walls[i] = false;
    n.walls[(i + 2) % 4] = false;
    n.visited = true;
    stack.push(n);
  }
  // Braid: knock through a few extra walls so a wrong turn can loop back
  // instead of always ending in a dead end. Border walls stay shut.
  for (const cell of cells) {
    if (rng() > braidChance) continue;
    const closed = DIRS.map((d, i) => ({ d, i })).filter(({ d, i }) =>
      cell.walls[i] && at(cell.x + d.dx, cell.y + d.dy));
    if (closed.length === 0) continue;
    const { d, i } = closed[Math.floor(rng() * closed.length)];
    cell.walls[i] = false;
    at(cell.x + d.dx, cell.y + d.dy).walls[(i + 2) % 4] = false;
  }
  return { cols, rows, cells, at };
}

export function openNeighbours(maze, x, y) {
  const cell = maze.at(x, y);
  if (!cell) return [];
  const out = [];
  DIRS.forEach((d, i) => {
    if (!cell.walls[i]) out.push({ x: x + d.dx, y: y + d.dy, dir: i });
  });
  return out;
}

// Breadth-first distances from one cell to every reachable cell.
export function distanceField(maze, sx, sy) {
  const dist = new Map();
  const queue = [{ x: sx, y: sy }];
  dist.set(sy * maze.cols + sx, 0);
  while (queue.length > 0) {
    const cur = queue.shift();
    const d = dist.get(cur.y * maze.cols + cur.x);
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const key = n.y * maze.cols + n.x;
      if (!dist.has(key)) { dist.set(key, d + 1); queue.push(n); }
    }
  }
  return dist;
}

// Shortest open path between two cells, as a list of cells (start excluded).
export function findPath(maze, sx, sy, tx, ty) {
  const prev = new Map();
  const queue = [{ x: sx, y: sy }];
  prev.set(sy * maze.cols + sx, null);
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === tx && cur.y === ty) break;
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const key = n.y * maze.cols + n.x;
      if (!prev.has(key)) { prev.set(key, cur); queue.push(n); }
    }
  }
  const endKey = ty * maze.cols + tx;
  if (!prev.has(endKey)) return [];
  const path = [];
  let cur = { x: tx, y: ty };
  while (cur && !(cur.x === sx && cur.y === sy)) {
    path.unshift({ x: cur.x, y: cur.y });
    cur = prev.get(cur.y * maze.cols + cur.x);
  }
  return path;
}

export function isDeadEnd(maze, x, y) {
  return openNeighbours(maze, x, y).length === 1;
}
