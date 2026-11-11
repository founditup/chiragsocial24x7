import test from 'node:test';
import assert from 'node:assert/strict';
import {MatchEngine,findMatches,adjacent} from './engine.mjs';
import {levelConfig,dailyConfig,seededRandom,LEVELS} from './levels.mjs';

const blank=()=>Array.from({length:64},(_,i)=>({id:i+1,type:i+100,special:null,lock:0}));
const set=(b,cells,type=0)=>cells.forEach(i=>{b[i].type=type;});
test('ten authored levels and unbounded deterministic level configuration',()=>{
  assert.equal(LEVELS.length,10);assert.equal(levelConfig(1).moves,25);
  for(const n of [11,30,51,1000,1000000]){const c=levelConfig(n);assert.equal(c.level,n);assert.ok(c.moves>=15);assert.ok(c.pool.length>=4);assert.deepEqual(c,levelConfig(n));}
  assert.throws(()=>levelConfig(0));assert.throws(()=>levelConfig(NaN));
});
test('adjacency never wraps rows or admits out-of-board cells',()=>{
  assert.equal(adjacent(7,8),false);assert.equal(adjacent(0,-1),false);assert.equal(adjacent(63,64),false);assert.equal(adjacent(0,8),true);assert.equal(adjacent(5,6),true);
});
test('match 3 has no special',()=>{const b=blank();set(b,[9,10,11]);const g=findMatches(b);assert.equal(g.length,1);assert.equal(g[0].special,null);});
test('horizontal and vertical four produce directional specials',()=>{
  for(const [cells,special] of [[[9,10,11,12],'row'],[[1,9,17,25],'column']]){const b=blank();set(b,cells);assert.equal(findMatches(b)[0].special,special);}
});
test('five or more in a line produces a bomb',()=>{const b=blank();set(b,[8,9,10,11,12,13]);assert.equal(findMatches(b)[0].special,'bomb');});
test('L and T runs merge into one area special',()=>{
  for(const cells of [[8,9,10,18,26],[9,10,11,18,26]]){const b=blank();set(b,cells);const g=findMatches(b);assert.equal(g.length,1);assert.equal(g[0].cells.length,5);assert.equal(g[0].special,'blast');}
});
test('unrelated same-colored matches remain separate',()=>{const b=blank();set(b,[0,1,2,40,41,42]);assert.equal(findMatches(b).length,2);});
test('locks interrupt matches and cannot be swapped',()=>{
  const b=blank();set(b,[0,1,2]);b[1].lock=1;assert.equal(findMatches(b).length,0);
  const e=new MatchEngine(levelConfig(1),seededRandom(1));e.board=b;assert.equal(e.canSwap(0,1),false);
});
test('invalid swap leaves moves, score, and board untouched',()=>{
  const e=new MatchEngine(levelConfig(1),seededRandom(18)),before=e.snapshot();assert.equal(e.swap(7,8).valid,false);assert.deepEqual(e.snapshot(),before);
});
test('valid swap consumes one move and all cascades settle',()=>{
  const e=new MatchEngine(levelConfig(3),seededRandom(42)),pair=e.validMoves()[0],moves=e.moves,result=e.swap(...pair);
  assert.ok(result.valid);assert.equal(e.moves,moves-1);assert.equal(e.board.length,64);assert.ok(e.board.every(Boolean));assert.ok(result.frames.some(f=>f.phase==='clear'));if(!e.ended)assert.equal(findMatches(e.board).length,0);
});
test('four-match special is retained at a swapped cell',()=>{
  const e=new MatchEngine({...levelConfig(1),goals:{0:999}},seededRandom(42));e.board=blank();set(e.board,[8,9,10,19]);
  const result=e.swap(19,11),creation=result.frames.find(f=>f.created?.length);
  assert.ok(result.valid);assert.equal(creation.created[0].i,11);assert.equal(creation.board[11].special,'row');assert.ok(!creation.removed.includes(11));
});
test('bomb plus normal clears its target category',()=>{
  const e=new MatchEngine(levelConfig(1),seededRandom(3));e.board=blank();e.board[0].special='bomb';set(e.board,[1,11,35],3);
  const r=e.swap(0,1),clear=r.frames.find(f=>f.phase==='clear');assert.ok(r.valid);assert.ok([0,1,11,35].every(i=>clear.removed.includes(i)));assert.ok(e.collected[3]>=3);
});
test('bomb plus bomb clears all 64 unlocked cells',()=>{
  const e=new MatchEngine(levelConfig(1),seededRandom(3));e.board=blank();e.board[0].special=e.board[1].special='bomb';const r=e.swap(0,1);assert.equal(r.frames.find(f=>f.phase==='clear').removed.length,64);
});
test('row/row, column/column, cross, and area combinations expand',()=>{
  const e=new MatchEngine(levelConfig(1),seededRandom(3));
  for(const [a,b,min] of [['row','row',24],['column','column',24],['row','column',20],['blast','row',25],['bomb','row',15]]){
    e.board=blank();e.board[27].special=a;e.board[28].special=b;assert.ok(new Set(e.combo(27,28)).size>=min,`${a}/${b}`);
  }
});
test('special effects chain into neighboring specials',()=>{
  const e=new MatchEngine(levelConfig(1),seededRandom(3));e.board=blank();e.board[0].special='row';e.board[3].special='column';const frames=[];e.clear([0],[],1,frames);const f=frames[0];assert.equal(f.activations,2);assert.ok(f.removed.includes(59));
});
test('each obstacle takes one hit per wave even with multiple adjacent cells',()=>{
  const e=new MatchEngine(levelConfig(1),seededRandom(3));e.board=blank();e.board[9].lock=2;const id=e.board[9].id;e.clear([1,8,10,17],[],1,[]);assert.equal(e.board[9].lock,1);assert.equal(e.board[9].id,id);
  e.clear([9],[],1,[]);assert.equal(e.collected.obstacle,1);assert.equal(e.board[9].lock,0);
});
test('gravity respects stationary obstacle-separated column segments',()=>{
  const e=new MatchEngine(levelConfig(1),seededRandom(3));e.board=blank();e.board[24].lock=2;const id=e.board[24].id,fallId=e.board[32].id;e.board[56]=null;e.gravity();assert.equal(e.board[24].id,id);assert.equal(e.board[40].id,fallId);assert.ok(e.board.every(Boolean));
});
test('shuffle preserves locks and produces a playable match-free board',()=>{
  const e=new MatchEngine(levelConfig(8),seededRandom(31));e.board.forEach((t,i)=>{if(!t.lock)t.type=(i%8+(i/8|0))%5;});const locks=e.board.map((t,i)=>t.lock?[i,t.id,t.lock]:null).filter(Boolean);
  e.ensurePlayable();assert.equal(findMatches(e.board).length,0);assert.ok(e.validMoves().length);locks.forEach(([i,id,hp])=>{assert.equal(e.board[i].id,id);assert.equal(e.board[i].lock,hp);});
});
test('boosters are move-free, and extra moves adds exactly five',()=>{
  for(const kind of ['hammer','row','column','color','moves']){const e=new MatchEngine(levelConfig(1),seededRandom(7)),moves=e.moves;assert.ok(e.boost(kind,0).valid);assert.equal(e.moves,moves+(kind==='moves'?5:0));}
});
test('win and loss lock further swaps and booster usage',()=>{
  const e=new MatchEngine({...levelConfig(1),goals:{0:0}},seededRandom(9));e.swap(...e.validMoves()[0]);assert.equal(e.won(),true);assert.equal(e.ended,true);assert.equal(e.boost('moves',0).valid,false);
  const fail=new MatchEngine({...levelConfig(1),moves:1,goals:{0:10000}},seededRandom(9));const r=fail.swap(...fail.validMoves()[0]);assert.equal(r.frames.at(-1).loss,true);assert.equal(fail.moves,0);assert.equal(fail.swap(0,1).valid,false);
});
test('daily boards reproduce by UTC day and mode',()=>{
  const cfg=dailyConfig('2026-09-18'),a=new MatchEngine(cfg,seededRandom('2026-09-18:smoking')),b=new MatchEngine(cfg,seededRandom('2026-09-18:smoking'));assert.deepEqual(a.board,b.board);
});
test('property smoke: 120 boards remain full, legal and playable through cascades',()=>{
  for(let level=1;level<=40;level++)for(let seed=0;seed<3;seed++){
    const e=new MatchEngine(levelConfig(level),seededRandom(level*100+seed));assert.equal(findMatches(e.board).length,0);let turns=0;
    while(!e.ended&&turns++<40){const moves=e.validMoves();assert.ok(moves.length);const prior=e.moves;assert.ok(e.swap(...moves[seed%moves.length]).valid);assert.equal(e.moves,prior-1);assert.equal(e.board.length,64);assert.ok(e.board.every(Boolean));assert.equal(new Set(e.board.map(t=>t.id)).size,64);if(!e.ended)assert.equal(findMatches(e.board).length,0);}
  }
});
