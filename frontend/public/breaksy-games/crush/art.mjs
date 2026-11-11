const drawings={
 water:'<path fill="url(#a)" d="M32 6C27 16 13 29 13 41a19 19 0 0038 0C51 29 37 16 32 6Z"/><path d="M21 37c-3 9 1 13 6 14" fill="none" stroke="#c9fbff" stroke-width="5" stroke-linecap="round"/>',
 apple:'<path fill="#54a62c" d="M32 18Q33 4 49 8Q47 19 32 18Z"/><path stroke="#75431e" stroke-width="4" d="M32 22l-2-13"/><path fill="url(#a)" d="M32 22C6 9 7 38 14 50c7 12 13 5 18 5s12 7 18-5c8-15 6-39-18-28Z"/><path d="M19 28q-5 7-2 15" fill="none" stroke="#ffe1c8" stroke-width="5" stroke-linecap="round"/>',
 shoe:'<path fill="url(#a)" d="M8 38l8-20 12 7 9 13 15 5q8 2 7 12H6q-4-9 2-17Z"/><path fill="#f1ffff" d="M7 50h51v7H7Z"/><path stroke="#f1ffff" stroke-width="4" stroke-linecap="round" d="M25 29l8-3m-3 10 8-3m-24 5 10 5"/>',
 heart:'<path fill="url(#a)" d="M32 56L9 34C-5 14 20 2 32 19 44 2 69 14 55 34Z"/><path d="M14 24q0-8 8-6" stroke="#ffe2ed" stroke-width="5" fill="none" stroke-linecap="round"/>',
 moon:'<path fill="url(#a)" d="M41 7C12 0 1 34 20 51c18 15 39 1 39-15C37 49 21 24 41 7Z"/><path fill="#fffbe0" d="M49 8l3 7 8 2-8 3-3 8-3-8-8-3 8-2Z"/>',
 breath:'<path d="M8 24h31c15 0 15-19 4-17m-32 27h40c12 0 11 18 1 17M9 44h19c12 0 10 14 1 12" stroke="url(#a)" stroke-width="8" fill="none" stroke-linecap="round"/>',
 cigarette:'<g transform="rotate(-38 32 32)"><rect x="6" y="24" width="48" height="16" rx="5" fill="#f4f2e7"/><path fill="#b6987a" d="M7 24h16v16H7Z"/><path fill="#777b84" d="M49 24h6v16h-6Z"/><path d="M26 25v14" stroke="#c4c4be" stroke-width="2"/></g><path d="M49 17q-4-5 1-10" stroke="#dae6ee" fill="none" stroke-width="4" stroke-linecap="round"/>',
 cloud:'<path fill="url(#a)" d="M12 48C-1 45 2 29 14 28 9 11 30 5 37 18 53 9 62 26 54 33 68 47 45 57 38 48c-8 9-18 9-26 0Z"/><path d="M17 27q-1-8 8-8" fill="none" stroke="#f4fcff" stroke-width="4" stroke-linecap="round"/>',
 pack:'<rect x="14" y="10" width="36" height="46" rx="6" fill="#dadce1"/><path fill="#858b96" d="M14 28h36v22H14Z"/><path d="M23 19h18M24 40h16" stroke="#f7f9fa" stroke-width="5" stroke-linecap="round"/><path d="M17 55l33-42" stroke="#b34f58" stroke-width="4"/>',
 bottle:'<path fill="url(#a)" d="M26 8h12v14c1 7 11 10 11 18v15H15V40c0-8 10-11 11-18Z"/><rect x="25" y="5" width="14" height="8" rx="2" fill="#707987"/><path fill="#e7e8de" d="M16 38h32v12H16Z"/><path d="M20 51L44 26" stroke="#ad6268" stroke-width="4"/>',
 glass:'<path d="M16 9h32l-4 29q-12 9-24 0Z" fill="#d6dfe5"/><path d="M19 25h26l-3 13q-10 7-20 0Z" fill="#aaa491"/><path d="M32 43v12m-11 1h22" stroke="#ebf6f9" stroke-width="5" stroke-linecap="round"/><path d="M14 49L49 12" stroke="#ad6268" stroke-width="4"/>',
 temptation:'<path d="M31 5L4 52h56Z" fill="#e6c281"/><path d="M32 22v13m0 7v3" stroke="#7c6960" stroke-width="6" stroke-linecap="round"/>',
 vape:'<g transform="rotate(30 32 32)"><rect x="22" y="18" width="21" height="40" rx="6" fill="url(#a)"/><path fill="#5d6974" d="M27 6h12v15H27Z"/><path d="M28 30v15" stroke="#e7edf0" stroke-width="3" stroke-linecap="round"/><circle cx="33" cy="50" r="3" fill="#c7d6de"/></g>',
 pod:'<path d="M20 8h24v16H20Z" fill="#5e6872"/><rect x="17" y="21" width="30" height="35" rx="10" fill="url(#a)"/><path d="M25 28h14v15H25Z" fill="#c9d2da"/><path d="M15 54l34-39" stroke="#b46a73" stroke-width="4"/>',
};
export const TILE_NAMES={smoking:['Cigarette','Smoke cloud','Cigarette pack'],alcohol:['Bottle','Glass','Temptation'],vaping:['Vape device','Vapor cloud','Vape pod']};
const healthy=['Water','Apple','Running shoe','Heart','Sleep','Breath'];
export function tileName(type,mode='smoking'){return type<3?TILE_NAMES[mode][type]:healthy[type-3];}
export function tileArt(type,mode='smoking',special){
 const keys=mode==='alcohol'?['bottle','glass','temptation']:mode==='vaping'?['vape','cloud','pod']:['cigarette','cloud','pack'];
 const key=type<3?keys[type]:['water','apple','shoe','heart','moon','breath'][type-3];
 const colors={water:['#71efff','#079bdf'],apple:['#ff8d60','#e6323e'],shoe:['#6ff8bc','#0aa288'],heart:['#ff97ba','#ec396e'],moon:['#fff2aa','#f1b72c'],breath:['#e6fdff','#68bde8'],cloud:['#eef9ff','#94a9be'],bottle:['#a9b8ad','#667b70'],vape:['#b7bdd0','#798297'],pod:['#b7bdd0','#798297']};
 const c=colors[key]||['#e5e9f0','#8c97a7'];
 const shape=special==='bomb'?'<path fill="url(#a)" d="M32 4l7 17 19 2-14 13 4 20-16-10-17 10 4-20L5 23l20-2Z"/><circle cx="32" cy="31" r="9" fill="#fff6b2"/>':drawings[key];
 const overlay=special==='row'?'<path d="M5 55h54" stroke="#fff" stroke-width="5" stroke-dasharray="7 3"/>':special==='column'?'<path d="M55 5v54" stroke="#fff" stroke-width="5" stroke-dasharray="7 3"/>':special==='blast'?'<circle cx="32" cy="32" r="28" stroke="#fff7a0" stroke-width="4" fill="none"/>':'';
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="a" x2=".3" y2="1"><stop stop-color="${special==='bomb'?'#fff4a0':c[0]}"/><stop offset="1" stop-color="${special==='bomb'?'#f19924':c[1]}"/></linearGradient><filter id="s" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="2" stdDeviation="1" flood-color="#123750" flood-opacity=".4"/></filter></defs><g filter="url(#s)" stroke-linejoin="round">${shape}</g>${overlay}</svg>`;
 return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
