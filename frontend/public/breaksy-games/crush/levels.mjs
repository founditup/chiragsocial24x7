export const LEVELS = [
  {moves:25, goals:{0:15}, pool:[0,3,4,5,6], title:'A fresh start'},
  {moves:25, goals:{3:20}, pool:[0,3,4,5,6], title:'A little refresh'},
  {moves:25, goals:{0:20,6:10}, pool:[0,3,4,5,6], title:'Heart over habit'},
  {moves:22, goals:{1:15}, pool:[0,1,3,4,6], title:'Clear the air'},
  {moves:22, goals:{3:15,4:15}, pool:[0,3,4,5,6], title:'Good things grow'},
  {moves:26, goals:{0:20,3:15}, pool:[0,2,3,4,6], obstacles:3, title:'Make a little magic'},
  {moves:25, goals:{1:18,obstacle:4}, pool:[1,3,4,5,6], obstacles:4, title:'Clouds will pass'},
  {moves:24, goals:{6:18,7:12}, pool:[0,3,4,6,7], obstacles:4, strength:2, title:'Rest. Reset. Rise.'},
  {moves:24, goals:{2:18,8:12}, pool:[2,3,4,6,8], obstacles:5, strength:2, title:'Room to breathe'},
  {moves:22, goals:{0:20,3:15,obstacle:6}, pool:[0,1,3,4,6], obstacles:6, strength:2, title:'Your first milestone'},
];
export const WORLDS = ['Fresh Start','First Steps','Stronger Days','Clear Mind City','Freedom Mountain','New Life'];
export function worldFor(level) { return WORLDS[Math.min(5, Math.floor((level-1)/20))]; }
export function levelConfig(level) {
  if (!Number.isSafeInteger(level) || level < 1) throw new Error('Invalid level');
  const preset = LEVELS[level-1];
  if (preset) return {...structuredClone(preset), level};
  const difficulty = Math.min(8, Math.floor(level/10));
  const craving = level % 3, healthy = 3 + level % 6;
  const pool = [...new Set([craving, healthy,3,4,6,5 + level%4])];
  return {level, title:worldFor(level), moves:Math.max(20,28-difficulty), pool,
    goals:{[craving]:18+difficulty, [healthy]:14+difficulty, ...(level%3===0?{obstacle:Math.min(10,4+difficulty)}:{})},
    obstacles:Math.min(10,4+difficulty), strength:level>30?3:level>15?2:1};
}
export function seededRandom(seed) {
  let n = typeof seed==='number' ? seed : [...seed].reduce((a,c)=>(Math.imul(a,31)+c.charCodeAt(0))|0,7);
  return () => { n |= 0; n = n + 0x6D2B79F5 | 0; let t=Math.imul(n ^ n>>>15,1|n); t ^= t+Math.imul(t ^ t>>>7,61|t); return ((t ^ t>>>14)>>>0)/4294967296; };
}
export function dailyConfig(day) { return {level:1, daily:day, title:"Today's Crush", moves:28, goals:{craving:30}, pool:[0,1,3,4,6], obstacles:4, strength:1}; }
