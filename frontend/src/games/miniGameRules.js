export function shuffled(items, random = Math.random) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export const routes = [
  { map: ["S..F.", "##.#.", "..F..", ".#.##", "....G"], moves: 12 },
  { map: ["F...G", ".###.", "S..F.", ".##.#", "..F.."], moves: 17 },
  { map: ["S...F", ".###.", "..F..", "##.#.", "F...G"], moves: 20 },
].map(({ map, moves }) => ({ cells: map.join(""), moves }));

export function routeNeighbors(position) {
  const row = Math.floor(position / 5), column = position % 5;
  const neighbors = [];
  if (row > 0) neighbors.push(position - 5);
  if (column > 0) neighbors.push(position - 1);
  if (column < 4) neighbors.push(position + 1);
  if (row < 4) neighbors.push(position + 5);
  return neighbors;
}

export function balanceRound(random = Math.random) {
  const weights = shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9], random).slice(0, 7);
  return { weights, target: weights.slice(0, 3).reduce((sum, weight) => sum + weight, 0) };
}

export function mirrorCell(cell, vertical) {
  const row = Math.floor(cell / 5), column = cell % 5;
  return vertical ? row * 5 + 4 - column : (4 - row) * 5 + column;
}

export const codes = [
  { digits: [2, 4, 6], clues: [6 - 2, 2 + 4 + 6, 2 * 2] },
  { digits: [3, 6, 7], clues: [7 - 3, 3 + 6 + 7, 3 * 2] },
  { digits: [4, 8, 9], clues: [9 - 4, 4 + 8 + 9, 4 * 2] },
  { digits: [1, 2, 8], clues: [8 - 1, 1 + 2 + 8, 1 * 2] },
];

export function sameCells(first, second) {
  return first.length === second.length && first.every((cell) => second.includes(cell));
}
