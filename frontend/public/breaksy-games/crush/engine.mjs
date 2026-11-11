export const SIZE = 8;
const clone = b => b.map(t=>t?{...t}:null);
export const adjacent = (a,b) => Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&b>=0&&a<64&&b<64&&Math.abs(a%8-b%8)+Math.abs((a/8|0)-(b/8|0))===1;
const neighbors = i => [i-8,i+8,i%8?i-1:-1,i%8<7?i+1:-1].filter(j=>j>=0&&j<64);

// Merge intersecting runs so a T/L earns one area special, not two line specials.
export function findMatches(board) {
  const runs=[];
  for(let axis=0;axis<2;axis++) for(let line=0;line<8;line++) {
    let run=[];
    const flush=()=>{if(run.length>=3)runs.push({cells:run,axis});run=[];};
    for(let p=0;p<8;p++) {
      const i=axis? p*8+line:line*8+p, tile=board[i];
      if(!tile||tile.lock||tile.special==='bomb'){flush();continue;}
      if(run.length&&board[run[0]].type!==tile.type)flush();
      run.push(i);
    }
    flush();
  }
  const groups=[];
  for(const run of runs) {
    const hits=groups.filter(g=>g.cells.some(i=>run.cells.includes(i)));
    const group={cells:[...run.cells],runs:[run]};
    for(const g of hits){group.cells.push(...g.cells);group.runs.push(...g.runs);groups.splice(groups.indexOf(g),1);}
    group.cells=[...new Set(group.cells)];groups.push(group);
  }
  return groups.map(g=>({...g,special:g.runs.some(r=>r.cells.length>=5)?'bomb':new Set(g.runs.map(r=>r.axis)).size>1?'blast':g.runs.some(r=>r.cells.length===4)?(g.runs[0].axis?'column':'row'):null}));
}
export class MatchEngine {
  constructor(config, rng=Math.random) {
    this.config=structuredClone(config);this.rng=rng;this.serial=0;this.moves=config.moves;this.score=0;this.collected={};this.board=[];this.ended=false;
    this.fillFresh();
    const positions=Array.from({length:36},(_,i)=>(1+(i/6|0))*8+1+i%6);
    for(let n=0;n<(config.obstacles||0);n++) {
      const k=Math.floor(this.rng()*positions.length), i=positions.splice(k,1)[0];
      this.board[i].lock=config.strength||1;
      this.board[i].obstacle=(config.strength||1)>2?'chain':(config.strength||1)>1?'stress':'cloud';
    }
    this.ensurePlayable();
  }
  tile(type) {return {id:++this.serial,type:type??this.config.pool[Math.floor(this.rng()*this.config.pool.length)],special:null,lock:0};}
  fillFresh() {
    this.board=[];
    for(let i=0;i<64;i++) {
      const allowed=this.config.pool.filter(t=>!(i%8>=2&&this.board[i-1].type===t&&this.board[i-2].type===t)&&!(i>=16&&this.board[i-8].type===t&&this.board[i-16].type===t));
      this.board.push(this.tile(allowed[Math.floor(this.rng()*allowed.length)]));
    }
  }
  canSwap(a,b) {
    if(!adjacent(a,b)||this.board[a]?.lock||this.board[b]?.lock)return false;
    const x=this.board[a],y=this.board[b];if(!x||!y)return false;
    if(x.special==='bomb'||y.special==='bomb'||(x.special&&y.special))return true;
    [this.board[a],this.board[b]]=[y,x];
    const valid=findMatches(this.board).some(g=>g.cells.includes(a)||g.cells.includes(b));
    [this.board[a],this.board[b]]=[x,y];return valid;
  }
  validMoves() {
    const out=[];
    for(let i=0;i<64;i++)for(const j of [i%8<7?i+1:-1,i+8])if(j>=0&&j<64&&this.canSwap(i,j))out.push([i,j]);
    return out;
  }
  ensurePlayable() {
    if(!findMatches(this.board).length&&this.validMoves().length)return false;
    const open=this.board.map((t,i)=>!t.lock?i:-1).filter(i=>i>=0), tiles=open.map(i=>this.board[i]);
    for(let attempt=0;attempt<150;attempt++) {
      for(let i=tiles.length-1;i>0;i--){const j=Math.floor(this.rng()*(i+1));[tiles[i],tiles[j]]=[tiles[j],tiles[i]];}
      open.forEach((p,i)=>{this.board[p]=tiles[i];});
      if(!findMatches(this.board).length&&this.validMoves().length)return true;
    }
    // Rare fallback regenerates only movable pieces; obstacle damage is preserved.
    const locks=this.board.map((t,i)=>t.lock?{i,t}:null).filter(Boolean);
    for(let attempt=0;attempt<200;attempt++) {
      this.fillFresh(); locks.forEach(({i,t})=>{this.board[i]=t;});
      if(!findMatches(this.board).length&&this.validMoves().length)return true;
    }
    throw new Error('Cannot construct a playable board');
  }
  snapshot(extra={}) {return {board:clone(this.board),score:this.score,moves:this.moves,collected:{...this.collected},...extra};}
  add(type,n=1){this.collected[type]=(this.collected[type]||0)+n;}
  won(){return Object.entries(this.config.goals).every(([t,n])=>(this.collected[t]||0)>=n);}
  area(i,r=1){const cells=[];for(let y=0;y<8;y++)for(let x=0;x<8;x++)if(Math.abs(x-i%8)<=r&&Math.abs(y-(i/8|0))<=r)cells.push(y*8+x);return cells;}
  line(i,axis,width=0){return this.board.map((_,j)=>Math.abs(axis==='row'?(j/8|0)-(i/8|0):j%8-i%8)<=width?j:-1).filter(j=>j>=0);}
  combo(a,b) {
    const x=this.board[a],y=this.board[b],sx=x.special,sy=y.special;
    if(sx==='bomb'&&sy==='bomb')return Array.from({length:64},(_,i)=>i);
    if(sx==='bomb'||sy==='bomb'){
      const target=sx==='bomb'?y:x;
      const cells=[a,b];this.board.forEach((t,i)=>{if(t.type===target.type){cells.push(i);if(target.special)cells.push(...this.line(i,'row'),...this.line(i,'column'));}});return cells;
    }
    if(sx==='blast'||sy==='blast')return [...this.area(a,2),...this.area(b,2),...this.line(a,'row'),...this.line(b,'column')];
    if(sx===sy)return [...this.line(a,sx,1),...this.line(b,sy,1)];
    return [...this.line(a,'row'),...this.line(a,'column'),...this.line(b,'row'),...this.line(b,'column')];
  }
  clear(indices,created,combo,frames,matchEvents=[]) {
    const clear=new Set(indices), protectedCells=new Set(created.map(c=>c.i));let activations=0;
    // Expanding the set visits chained specials exactly once.
    for(const i of clear) {
      const t=this.board[i];if(!t||t.lock||protectedCells.has(i))continue;
      let effect=[];
      if(t.special==='row'||t.special==='column')effect=this.line(i,t.special);
      if(t.special==='blast')effect=this.area(i);
      if(t.special==='bomb')effect=this.board.map((v,j)=>v.type===t.type?j:-1).filter(j=>j>=0);
      if(t.special){activations++;effect.forEach(j=>clear.add(j));}
    }
    protectedCells.forEach(i=>clear.delete(i));
    const hitLocks=new Set();
    for(const i of clear){if(this.board[i]?.lock)hitLocks.add(i);else neighbors(i).forEach(j=>{if(this.board[j]?.lock)hitLocks.add(j);});}
    for(const i of hitLocks){this.board[i].lock--;if(!this.board[i].lock){this.add('obstacle');this.score+=50;}}
    const removed=[];
    for(const i of clear) {
      if(hitLocks.has(i)||!this.board[i])continue;
      const t=this.board[i];this.add(t.type);if(t.type<3)this.add('craving');removed.push(i);
    }
    this.score+=(removed.length*10+activations*100)*combo;
    for(const c of created) {this.board[c.i].special=c.special;this.score+=(c.special==='bomb'?50:20)*combo;}
    frames.push(this.snapshot({phase:'clear',removed,combo,created,events:matchEvents,activations}));
    removed.forEach(i=>{this.board[i]=null;});
    this.gravity();frames.push(this.snapshot({phase:'fall',combo}));
  }
  gravity(){
    for(let x=0;x<8;x++){
      let bottom=7;
      while(bottom>=0){
        if(this.board[bottom*8+x]?.lock){bottom--;continue;}
        let top=bottom;while(top>=0&&!this.board[top*8+x]?.lock)top--;
        const tiles=[];for(let y=bottom;y>top;y--)if(this.board[y*8+x])tiles.push(this.board[y*8+x]);
        for(let y=bottom;y>top;y--)this.board[y*8+x]=tiles[bottom-y]||this.tile();bottom=top-1;
      }
    }
  }
  resolve(frames,preferred=[],first=1){
    let combo=first, groups=findMatches(this.board);
    while(groups.length&&combo<=60){
      const created=groups.filter(g=>g.special).map(g=>({i:preferred.find(i=>g.cells.includes(i))??g.cells[Math.floor(g.cells.length/2)],special:g.special}));
      this.clear(groups.flatMap(g=>g.cells),created,combo,frames,groups.map(g=>({size:Math.max(...g.runs.map(r=>r.cells.length)),special:g.special})));
      if(this.won())break;
      groups=findMatches(this.board);combo++;preferred=[];
    }
    const win=this.won();let shuffled=false;
    if(!win&&this.moves>0)shuffled=this.ensurePlayable();
    if(win){this.score+=this.moves*50;this.ended=true;}else if(this.moves<=0)this.ended=true;
    frames.push(this.snapshot({phase:'settled',shuffled,win,loss:!win&&this.moves<=0}));return frames;
  }
  swap(a,b){
    if(this.ended||this.moves<=0||!this.canSwap(a,b))return {valid:false,frames:[]};
    const x=this.board[a],y=this.board[b];[this.board[a],this.board[b]]=[y,x];this.moves--;
    const frames=[this.snapshot({phase:'swap',swapped:[a,b]})];
    const special=x.special==='bomb'||y.special==='bomb'||(x.special&&y.special);
    if(special){const cells=this.combo(a,b);this.score+=250;this.clear(cells,[],1,frames);}
    return {valid:true,specialCombined:!!special,frames:this.resolve(frames,[b,a],special?2:1)};
  }
  boost(kind,i){
    if(this.ended||!Number.isInteger(i)||i<0||i>=64)return {valid:false,frames:[]};
    if(kind==='moves'){this.moves+=5;return {valid:true,frames:[this.snapshot({phase:'settled'})]};}
    const cells=kind==='hammer'?[i]:kind==='row'?this.line(i,'row'):kind==='column'?this.line(i,'column'):kind==='color'?this.board.map((t,j)=>t.type===this.board[i].type?j:-1).filter(j=>j>=0):null;
    if(!cells)return {valid:false,frames:[]};const frames=[];this.clear(cells,[],1,frames);return {valid:true,frames:this.resolve(frames,[],2)};
  }
}
