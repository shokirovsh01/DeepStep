export const SIDE = 4;
const TOTAL = SIDE * SIDE;
const DIRECTIONS = [[-1, 0], [0, 1], [1, 0], [0, -1]];

function neighbor(index, direction) {
  const [dy, dx] = DIRECTIONS[direction];
  const row = Math.floor(index / SIDE) + dy;
  const col = index % SIDE + dx;
  return row >= 0 && row < SIDE && col >= 0 && col < SIDE ? row * SIDE + col : -1;
}

export function rotateTile(mask) {
  return ((mask << 1) | (mask >> 3)) & 15;
}

export function connectedTiles(tiles) {
  const connected = new Set([0]);
  const queue = [0];
  for (const current of queue) {
    for (let direction = 0; direction < 4; direction++) {
      if (!(tiles[current] & (1 << direction))) continue;
      const next = neighbor(current, direction);
      const opposite = 1 << ((direction + 2) % 4);
      if (next < 0 || connected.has(next) || !(tiles[next] & opposite)) continue;
      connected.add(next);
      queue.push(next);
    }
  }
  return connected;
}

export function newNetwork() {
  const solved = Array(TOTAL).fill(0);
  const visited = new Set([0]);
  const path = [0];
  while (path.length) {
    const current = path.at(-1);
    const options = DIRECTIONS.map((_, direction) => [neighbor(current, direction), direction])
      .filter(([next]) => next >= 0 && !visited.has(next));
    if (!options.length) {
      path.pop();
      continue;
    }
    const [next, direction] = options[Math.floor(Math.random() * options.length)];
    solved[current] |= 1 << direction;
    solved[next] |= 1 << ((direction + 2) % 4);
    visited.add(next);
    path.push(next);
  }

  const tiles = solved.map((mask) => {
    const turns = Math.floor(Math.random() * 4);
    for (let step = 0; step < turns; step++) mask = rotateTile(mask);
    return mask;
  });
  if (connectedTiles(tiles).size === TOTAL) tiles[0] = rotateTile(tiles[0]);
  return tiles;
}
