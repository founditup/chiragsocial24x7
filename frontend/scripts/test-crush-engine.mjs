import assert from 'node:assert/strict';
import { MatchEngine, findMatches } from '../public/breaksy-games/crush/engine.mjs';
import { levelConfig, seededRandom } from '../public/breaksy-games/crush/levels.mjs';

let turns = 0;
let wins = 0;
const fixture = () => Array.from({ length: 64 }, (_, i) => ({ id: i, type: i, lock: 0, special: null }));
for (const [cells, special] of [
  [[0, 1, 2], null], [[0, 1, 2, 3], 'row'], [[0, 8, 16, 24], 'column'],
  [[0, 1, 2, 3, 4], 'bomb'], [[0, 8, 16, 17, 18], 'blast'],
]) {
  const board = fixture();
  cells.forEach(i => { board[i].type = 100; });
  assert.equal(findMatches(board)[0]?.special, special);
}
for (let level = 1; level <= 60; level++) {
  for (let seed = 1; seed <= 3; seed++) {
    const random = seededRandom(level * 100 + seed);
    const game = new MatchEngine(levelConfig(level), random);
    assert.equal(findMatches(game.board).length, 0, 'Fresh board must not match itself');
    assert.ok(game.validMoves().length, 'Fresh board must be playable');
    const original = JSON.stringify(game.snapshot());
    assert.equal(game.swap(0, 63).valid, false, 'Nonadjacent swaps must be rejected');
    assert.equal(JSON.stringify(game.snapshot()), original, 'Invalid swaps must not mutate progress');
    while (!game.ended) {
      const options = game.validMoves();
      assert.ok(options.length, 'Live board must have a legal move');
      const before = game.moves;
      const [a, b] = options[Math.floor(random() * options.length)];
      assert.equal(game.swap(a, b).valid, true);
      assert.equal(game.moves, before - 1);
      assert.equal(game.board.length, 64);
      assert.ok(game.board.every(Boolean), 'Gravity must refill every cell');
      turns++;
      assert.ok(turns < 10000, 'Finite move budget must terminate each level');
    }
    if (game.won()) wins++;
  }
}
console.log(JSON.stringify({ boards: 180, turns, wins, result: 'passed' }));
