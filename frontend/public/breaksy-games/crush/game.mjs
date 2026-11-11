import {MatchEngine} from './engine.mjs';
import {levelConfig,dailyConfig,seededRandom,worldFor} from './levels.mjs';
import {tileArt,tileName} from './art.mjs';

document.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/breaksy-games/crush/mobile.css">');

const $=s=>document.querySelector(s), app=$('#app'), modal=$('#settings');
const params=new URLSearchParams(location.search), userId=params.get('userId')||'guest';
const saveKey=`breaksy:crush:v1:${encodeURIComponent(userId)}`;
const nowDay=()=>new Date().toISOString().slice(0,10);
const emptyProgress=()=>({unlocked:1,levels:{}});
const defaults=()=>({version:1,mode:null,modes:{smoking:emptyProgress(),alcohol:emptyProgress(),vaping:emptyProgress()},daily:{},settings:{sound:true,music:false,vibration:false,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches},analytics:[],sessions:0,lastVisit:null});
let storageOK=true;
function readSave(){
  const base=defaults();
  try{
    const raw=JSON.parse(localStorage.getItem(saveKey)||'null');
    if(raw?.version!==1)return base;
    if(['smoking','alcohol','vaping'].includes(raw.mode))base.mode=raw.mode;
    for(const key of Object.keys(base.modes)){
      const old=raw.modes?.[key];
      if(old&&Number.isSafeInteger(old.unlocked)&&old.unlocked>=1&&old.levels&&typeof old.levels==='object')base.modes[key]={unlocked:old.unlocked,levels:old.levels};
    }
    if(raw.daily&&typeof raw.daily==='object')base.daily=raw.daily;
    for(const key of Object.keys(base.settings))if(typeof raw.settings?.[key]==='boolean')base.settings[key]=raw.settings[key];
    base.analytics=Array.isArray(raw.analytics)?raw.analytics.slice(-400):[];
    base.sessions=Number.isSafeInteger(raw.sessions)?raw.sessions:0;base.lastVisit=raw.lastVisit||null;
  }catch{storageOK=false;}return base;
}
const save=readSave();
function persist(){try{localStorage.setItem(saveKey,JSON.stringify(save));}catch{storageOK=false;}}
function track(event,data={}){save.analytics.push({event,at:Date.now(),mode:save.mode,...data});save.analytics=save.analytics.slice(-400);persist();}
let mode=save.mode||'smoking',view='mode',page=0,engine=null,config=null,run=null,busy=false,selected=null,armed=null,loadout=new Set(['hammer','row','moves']),used=new Set(),epoch=0,sessionLevels=0;
const openedAt=Date.now();
save.sessions++;track('game_opened',{session:save.sessions,returning:!!save.lastVisit});save.lastVisit=Date.now();persist();
document.body.classList.toggle('reduced',save.settings.reduced);
const progress=()=>save.modes[mode];
const record=()=>config.daily?save.daily[`${config.daily}:${mode}`]:progress().levels[config.level];
const fmt=n=>Math.round(n||0).toLocaleString();
const button=(action,label,cls='secondary',extra='')=>`<button class="${cls}" data-action="${action}" ${extra}>${label}</button>`;
const icon=(action,label,glyph)=>button(action,glyph,'icon-button',`aria-label="${label}" title="${label}"`);
const fox=(cls='fox-art')=>`<span class="${cls} fox-portrait"><img src="/breaksy-games/shared-art/fox-city.png" alt="Breaksy fox in a blue hoodie" draggable="false"></span>`;
function bridge(event,data={}){
  const payload={type:`breaksy:game-${event}`,game:'crush',score:engine?.score||0,runId:run?.id||null,level:config?.level||null,firstCompletion:run?.firstCompletion||false,...data};
  let origin='*';try{if(document.referrer)origin=new URL(document.referrer).origin;}catch{}
  if(parent!==window)parent.postMessage(payload,origin);
  window.ReactNativeWebView?.postMessage(JSON.stringify(payload));
}
function announce(message){$('#announcer').textContent=message;}
function renderMode(){
  view='mode';epoch++;app.className='';
  app.innerHTML=`<div class="topbar">${icon('exit','Back to Breaksy','&#8249;')}<span class="brand-mini">breaksy</span>${icon('settings','Settings','&#9881;')}</div><section class="scene"><h1 class="logo">CRAVING<span>CRUSH</span></h1><p class="tagline">Match. Crush. Stay strong.</p><div class="speech">Small steps.<br>Big wins.</div></section><h2 class="mode-title">What are you quitting?</h2><div class="mode-list">${['smoking','alcohol','vaping'].map(m=>button(`mode:${m}`,`<img src="${tileArt(0,m)}" alt=""><span>${m[0].toUpperCase()+m.slice(1)}</span><span class="radio" aria-hidden="true"></span>`,`mode-option ${mode===m?'selected':''}`,`aria-pressed="${mode===m}"`)).join('')}</div>${button('choose','Let\'s play','green primary')}<p class="fineprint">A little distraction, at your pace. No timers. No waiting for lives.</p>${!storageOK?'<p class="notice">Storage is unavailable. Progress lasts for this visit.</p>':''}`;
}
function renderMap(){
  view='map';epoch++;busy=false;app.className='';
  const p=progress(),start=page*10+1,dailyDone=save.daily[`${nowDay()}:${mode}`]?.completed;
  app.innerHTML=`<div class="topbar">${icon('mode-screen','Change quitting mode','&#8249;')}<span class="brand-mini">CRAVING CRUSH</span>${icon('settings','Settings','&#9881;')}</div><header class="map-heading"><div class="eyebrow">Your Breaksy journey</div><h1>${worldFor(start)}</h1><p>One good move at a time.</p></header>${button('daily',`<span class="daily-icon">&#9728;</span><span><strong>Today's Crush</strong><small>${dailyDone?'Completed. Play for a new best.':'Crush 30 craving tiles'}</small></span><span class="chevron">&#8250;</span>`,'daily')}<div class="journey">${Array.from({length:10},(_,i)=>{const n=start+i,r=p.levels[n];return `<div class="map-row">${button(`level:${n}`,`${n}<span class="stars" aria-label="${r?.stars||0} stars">${r?.completed?'&#9733;'.repeat(r.stars||1):''}</span>`,`level-node ${n<=p.unlocked?'unlocked':''} ${n===p.unlocked?'current':''}`,`data-level="${n}" aria-label="Level ${n}${r?.completed?', completed':''}${n>p.unlocked?', locked':''}" ${n>p.unlocked?'disabled':''}`)}</div>`;}).join('')}</div><div class="page-controls">${button('previous','&#8592;','icon-button',`aria-label="Previous ten levels" ${page===0?'disabled':''}`)}<span>Levels ${start} - ${start+9}</span>${button('next-page','&#8594;','icon-button',`aria-label="Next ten levels" ${start+10>p.unlocked?'disabled':''}`)}</div>${button('mode-screen',`${mode[0].toUpperCase()+mode.slice(1)} mode`,'subtle map-mode')}`;
}
const BOOSTERS={hammer:{name:'Hammer',glyph:'&#9874;'},row:{name:'Row',glyph:'&#8596;'},column:{name:'Column',glyph:'&#8597;'},color:{name:'Color',glyph:'&#10022;'},moves:{name:'+5 moves',glyph:'+5'}};
function boosterButton(key,pre=false){const b=BOOSTERS[key];return button(`${pre?'loadout':'booster'}:${key}`,`<span class="glyph">${b.glyph}</span><span>${b.name}</span>${!pre?`<span class="count">${used.has(key)?0:1}</span>`:''}`,`booster ${(pre?loadout.has(key):armed===key)?'selected':''}`,`title="${b.name}" aria-label="${b.name}${pre?'':used.has(key)?', used':', one available'}" aria-pressed="${pre?loadout.has(key):armed===key}" ${!pre&&used.has(key)?'disabled':''}`);}
function goalHTML(goals,collected=null){return Object.entries(goals).map(([t,n])=>{const got=Math.min(n,collected?.[t]||0),label=t==='craving'?'Cravings':t==='obstacle'?'Locks':tileName(+t,mode);return `<div class="goal-item" aria-label="${label}: ${collected?`${got} of `:''}${n}">${t==='obstacle'?'<span style="font-size:28px" aria-hidden="true">&#9635;</span>':`<img src="${tileArt(t==='craving'?0:+t,mode)}" alt="${label}">`}<span>${collected?got>=n?'&#10003;':`${got}/${n}`:n}</span></div>`;}).join('');}
function intro(level,daily=false){
  config=daily?dailyConfig(nowDay()):levelConfig(level);view='intro';epoch++;app.className='';
  const r=record();
  app.innerHTML=`<div class="topbar">${icon('map','Back to journey','&#8249;')}<span class="brand-mini">${worldFor(config.level)}</span>${icon('settings','Settings','&#9881;')}</div><section class="intro">${fox()}<div class="level-label">${daily?'Daily challenge':`Level ${level}`}</div><h1>${config.title}</h1><div class="goal-list">${goalHTML(config.goals)}</div><p>${config.moves} moves. Make them yours.</p><h2>Choose up to 3 boosters</h2><div class="loadout">${Object.keys(BOOSTERS).map(k=>boosterButton(k,true)).join('')}</div><p class="record">${r?.completed?`Best: ${fmt(r.bestScore)} &nbsp; ${'&#9733;'.repeat(r.stars)}<br>${r.bestMoves} moves left &middot; ${r.attempts} attempts`:'One of each selected booster, refreshed every run.'}</p>${button('start',r?.completed?'Play again':'Let\'s crush it','green primary')}<p class="fineprint">Match 4 for a line crusher. Match 5 for a craving bomb.<br>L and T matches create an area blast.</p></section>`;
}
function start(){
  audio.unlock();epoch++;busy=false;selected=null;armed=null;used=new Set();view='game';sessionLevels++;
  const old=record()||{attempts:0,bestScore:0,bestMoves:0,stars:0,completed:false};
  run={id:globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`,firstCompletion:!old.completed,oldBest:old.bestScore,finished:false,startedAt:Date.now(),boosterCount:0};
  const next={...old,attempts:(old.attempts||0)+1};
  if(config.daily)save.daily[`${config.daily}:${mode}`]=next;else progress().levels[config.level]=next;
  engine=new MatchEngine(config,config.daily?seededRandom(`${config.daily}:${mode}`):Math.random);
  track('level_started',{level:config.level,runId:run.id,daily:config.daily});if(old.completed)track('level_replayed',{level:config.level});if(config.daily)track('daily_challenge_started',{day:config.daily});
  bridge('start',{mode,daily:config.daily||null});
  app.className='game-view';
  app.innerHTML=`<header class="hud">${icon('leave','Back to journey','&#8249;')}<div class="hud-title"><small>${config.daily?"TODAY'S CRUSH":'CRAVING CRUSH'}</small><strong>${config.daily?'Daily challenge':`Level ${config.level}`}</strong></div>${icon('settings','Settings','&#9881;')}</header><div class="goal-bar"><div class="goals"></div><div class="moves"><strong id="moves"></strong><small>Moves</small></div></div><div class="score-strip"><span>SCORE <strong id="score">0</strong></span><span id="combo-label">Fresh start</span></div><div class="board-shell"><div class="board" role="grid" aria-label="Craving Crush board, 8 rows and 8 columns" aria-busy="false"></div></div><div class="companion">${fox()}<div><div class="speech" id="fox-speech">Let's crush that craving!</div><div class="progress-track" role="progressbar" aria-label="Goal progress" aria-valuemin="0" aria-valuemax="100"><div class="progress-fill"></div></div></div></div><div class="play-boosters">${[...loadout].map(k=>boosterButton(k)).join('')}</div><div class="play-footer">${button('hint','Hint','')} ${button('help','Match guide','')}</div>`;
  draw(engine.snapshot());bindBoard();announce(`${config.daily?'Daily challenge':`Level ${config.level}`}. ${config.moves} moves.`);
}
function draw(frame){
  if(view!=='game')return;
  $('#moves').textContent=frame.moves;$('.moves').classList.toggle('low',frame.moves<=5);$('#score').textContent=fmt(frame.score);$('.goals').innerHTML=goalHTML(config.goals,frame.collected);
  const total=Object.entries(config.goals).reduce((s,[t,n])=>s+Math.min(n,frame.collected[t]||0),0)/Object.values(config.goals).reduce((s,n)=>s+n,0)*100;
  $('.progress-fill').style.width=`${total}%`;$('.progress-track').setAttribute('aria-valuenow',Math.round(total));
  const board=$('.board'),active=document.activeElement?.dataset.cell;
  board.innerHTML=frame.board.map((t,i)=>`<button role="gridcell" class="tile ${t.special?'special':''} ${t.lock?'locked':''} ${selected===i?'picked':''} ${frame.removed?.includes(i)?'pop':''} ${frame.phase==='fall'?'fall':''} ${frame.swapped?.includes(i)?'swap':''}" data-cell="${i}" data-type="${t.type}" data-special="${t.special||''}" data-lock="${t.lock?`${t.obstacle==='chain'?'CHAIN':t.obstacle==='stress'?'LOCK':'MIST'} ${t.lock}`:''}" data-locked="${t.lock}" data-tile-id="${t.id}" aria-rowindex="${(i/8|0)+1}" aria-colindex="${i%8+1}" aria-selected="${selected===i}" aria-label="${tileName(t.type,mode)}${t.special?`, ${t.special}`:''}${t.lock?`, ${t.lock} lock hits left`:''}, row ${(i/8|0)+1}, column ${i%8+1}" ${busy?'aria-disabled="true"':''}><img src="${tileArt(t.type,mode,t.special)}" alt="" draggable="false"></button>`).join('');
  board.setAttribute('aria-busy',String(busy));if(active!==undefined)board.querySelector(`[data-cell="${active}"]`)?.focus({preventScroll:true});
  if(frame.phase==='clear'){
    audio.pop(frame.combo,frame.activations);if(save.settings.vibration)navigator.vibrate?.(frame.activations?35:12);
    if(frame.combo>1){toast(`COMBO x${frame.combo}!`);say(frame.combo>3?'AMAZING!':'Nice little streak!');$('#combo-label').textContent=`Combo x${frame.combo}`;}else say(frame.created?.length?'You made a special!':'Nice!');
  }
}
function say(text){const el=$('#fox-speech');if(el)el.textContent=text;announce(text);}
function toast(text){const old=$('.combo-toast');old?.remove();const el=document.createElement('div');el.className='combo-toast';el.textContent=text;$('.board-shell')?.append(el);setTimeout(()=>el.remove(),900);}
const delay=ms=>new Promise(r=>setTimeout(r,save.settings.reduced?20:ms));
async function animate(result){
  const token=epoch;busy=true;selected=null;
  let previous={...engine.collected};
  // Goal analytics compare against the first frame before any cascade removal.
  previous=result.frames[0]?.phase==='swap'?result.frames[0].collected:{};
  for(const frame of result.frames){
    if(token!==epoch||view!=='game')return;
    draw(frame);
    if(frame.phase==='clear'){
      for(const event of frame.events||[]){track(`match_${Math.min(5,event.size)}`,{level:config.level});if(event.special)track('special_created',{kind:event.special});}
      if(frame.combo>1)track('combo_created',{multiplier:frame.combo});
    }
    await delay(frame.phase==='clear'?260:frame.phase==='fall'?220:frame.phase==='swap'?130:0);
  }
  if(token!==epoch||view!=='game')return;
  busy=false;const last=result.frames.at(-1);draw(last);
  for(const [t,n] of Object.entries(config.goals))if((previous[t]||0)<n&&(engine.collected[t]||0)>=n)track('goal_completed',{goal:t,level:config.level});
  if(last.shuffled){say('Fresh mix. Same momentum!');toast('Fresh mix!');track('board_shuffled');}
  if(last.win||last.loss)finish(!!last.win);
}
function swap(a,b){
  if(busy||view!=='game')return;audio.unlock();const result=engine.swap(a,b);
  if(!result.valid){selected=null;draw(engine.snapshot());$('.board-shell').classList.remove('invalid');void $('.board-shell').offsetWidth;$('.board-shell').classList.add('invalid');say('Try a neighboring match.');return;}
  track('move_made',{level:config.level,moves:engine.moves});if(result.specialCombined)track('special_combined');animate(result);
}
function select(i){
  if(busy)return;
  if(armed){const kind=armed;armed=null;const result=engine.boost(kind,i);if(result.valid){used.add(kind);run.boosterCount++;track('booster_used',{kind,level:config.level});$('.play-boosters').innerHTML=[...loadout].map(k=>boosterButton(k)).join('');animate(result);}return;}
  if(engine.board[i].lock){say('Match beside it to break the lock.');return;}
  if(selected===null){selected=i;draw(engine.snapshot());}else if(selected===i){selected=null;draw(engine.snapshot());}else if(Math.abs(selected%8-i%8)+Math.abs((selected/8|0)-(i/8|0))===1){swap(selected,i);}else{selected=i;draw(engine.snapshot());}
}
function bindBoard(){
  const board=$('.board');let down=null,suppress=false;
  board.addEventListener('pointerdown',e=>{const cell=e.target.closest('[data-cell]');if(!cell||busy)return;down={i:+cell.dataset.cell,x:e.clientX,y:e.clientY,id:e.pointerId};board.setPointerCapture(e.pointerId);});
  board.addEventListener('pointerup',e=>{
    if(!down||e.pointerId!==down.id)return;const d=down;down=null;const dx=e.clientX-d.x,dy=e.clientY-d.y;board.releasePointerCapture(e.pointerId);
    if(Math.max(Math.abs(dx),Math.abs(dy))>14){const horizontal=Math.abs(dx)>Math.abs(dy),to=d.i+(horizontal?(dx>0?1:-1):(dy>0?8:-8));if((!horizontal||Math.abs(to%8-d.i%8)===1)&&to>=0&&to<64)swap(d.i,to);}else select(d.i);
    suppress=true;setTimeout(()=>{suppress=false;},0);
  });
  board.addEventListener('pointercancel',()=>{down=null;});
  board.addEventListener('click',e=>{if(!suppress&&e.detail===0){const cell=e.target.closest('[data-cell]');if(cell)select(+cell.dataset.cell);}});
  board.addEventListener('keydown',e=>{
    const cell=e.target.closest('[data-cell]');if(!cell)return;const i=+cell.dataset.cell,offset={ArrowLeft:-1,ArrowRight:1,ArrowUp:-8,ArrowDown:8}[e.key];
    if(offset){e.preventDefault();const j=i+offset;if(j>=0&&j<64&&(Math.abs(offset)===8||(i/8|0)===(j/8|0)))board.querySelector(`[data-cell="${j}"]`)?.focus();}
    if(e.key==='Escape'){selected=null;armed=null;draw(engine.snapshot());}
  });
}
function finish(win){
  if(run.finished)return;run.finished=true;view=win?'win':'loss';epoch++;busy=false;
  const stars=win?engine.moves>=Math.ceil(config.moves*.3)?3:engine.moves>=Math.ceil(config.moves*.12)?2:1:0;
  const best=win&&engine.score>run.oldBest;
  if(win){const r=record();Object.assign(r,{completed:true,bestScore:Math.max(r.bestScore||0,engine.score),bestMoves:Math.max(r.bestMoves||0,engine.moves),stars:Math.max(r.stars||0,stars)});
    if(!config.daily)progress().unlocked=Math.max(progress().unlocked,config.level+1);
    track('level_completed',{level:config.level,score:engine.score,stars,runId:run.id,duration:Date.now()-run.startedAt});
    if(best)track('new_high_score',{level:config.level,score:engine.score});if(stars===3)track('three_stars',{level:config.level});if(config.daily)track('daily_challenge_completed',{day:config.daily});
    bridge('complete',{score:engine.score,level:config.level,mode,daily:config.daily||null,stars,movesRemaining:engine.moves,firstCompletion:run.firstCompletion});audio.win();
  }else{track('level_failed',{level:config.level,score:engine.score,duration:Date.now()-run.startedAt});audio.tone(230,.25);}
  persist();app.className='';
  app.innerHTML=`<div class="topbar">${icon('map','Back to journey','&#8249;')}<span class="brand-mini">${config.daily?"TODAY'S CRUSH":`LEVEL ${config.level}`}</span>${icon('settings','Settings','&#9881;')}</div><section class="result"><div class="stars" aria-label="${stars} stars">${win?'&#9733;'.repeat(stars)+'<span style="opacity:.28">'+'&#9733;'.repeat(3-stars)+'</span>':'&#9825;'}</div><h1>${win?'Craving crushed!':'Craving got away!'}</h1><p>${win?'A little win. A stronger you.':'Almost! Give it another shot.'}</p>${fox('result-fox')}<div class="result-score">${fmt(engine.score)}</div>${best?'<span class="badge">NEW HIGH SCORE</span>':''}<dl><dt>Moves remaining</dt><dd>${engine.moves}</dd><dt>${win?'Goals completed':'Progress'}</dt><dd>${Object.entries(config.goals).filter(([t,n])=>(engine.collected[t]||0)>=n).length} / ${Object.keys(config.goals).length}</dd><dt>Personal best</dt><dd>${fmt(record()?.bestScore)}</dd></dl>${win?button(config.daily?'map':'next-level',config.daily?'Back to journey':'Next level','green primary'):button('retry','Try again','green primary')}<div class="actions">${button(win?'retry':'map',win?'Replay':'Back to journey')}</div><p class="fineprint">${win?'Your results are shared with Breaksy. Rewards are managed by the app.':'Take your time. Your next try is always ready.'}</p></section>`;
  announce(win?`Level complete. ${stars} stars. Score ${engine.score}.`:'Out of moves. You can try again.');if(win&&!save.settings.reduced)confetti();
}
function confetti(){const el=document.createElement('div');el.className='confetti';el.innerHTML=Array.from({length:30},(_,i)=>`<i style="left:${i*3.4}%;animation-delay:${i%7*.06}s"></i>`).join('');document.body.append(el);setTimeout(()=>el.remove(),2600);}
function settings(){
  modal.innerHTML=`<h2>A little fine-tuning</h2>${[['sound','Sound effects'],['music','Music'],['vibration','Vibration'],['reduced','Reduced motion']].map(([k,label])=>`<label>${label}<input type="checkbox" data-setting="${k}" ${save.settings[k]?'checked':''}></label>`).join('')}${button('close-dialog','All set','green primary')}${!storageOK?'<p class="notice">Progress cannot be saved on this device.</p>':''}`;modal.showModal();
}
function leave(){if(busy)return;modal.innerHTML=`<h2>Back to the journey?</h2><p>This run will end. Your completed levels are safe.</p>${button('confirm-leave','Leave level','secondary')}${button('close-dialog','Keep playing','green primary')}`;modal.showModal();}
function help(){modal.innerHTML='<h2>A little match magic</h2><p>Tap two neighbors, or swipe a tile. Match 3 or more.</p><p><strong>4 in a line:</strong> a row or column crusher.<br><strong>5 in a line:</strong> a color-clearing bomb.<br><strong>L or T:</strong> an area blast.</p><p>Swap two specials for a bigger clear. Match beside mist, locks, and chains to break them.</p>'+button('close-dialog','Got it','green primary');modal.showModal();}
async function action(name){
  const [key,value]=name.split(':');
  if(key==='settings')return settings();if(key==='close-dialog')return modal.close();if(key==='help')return help();
  if(key==='mode'){mode=value;return renderMode();}
  if(key==='choose'){save.mode=mode;track('mode_selected');page=Math.floor((progress().unlocked-1)/10);return renderMap();}
  if(key==='mode-screen')return renderMode();
  if(key==='exit'){bridge('exit');if(parent===window&&!window.ReactNativeWebView)location.assign('/play');return;}
  if(key==='map'){page=Math.floor(((config&&!config.daily?config.level:progress().unlocked)-1)/10);return renderMap();}
  if(key==='previous'){page=Math.max(0,page-1);return renderMap();}if(key==='next-page'){if((page+1)*10<progress().unlocked)page++;return renderMap();}
  if(key==='level'&&+value<=progress().unlocked)return intro(+value);
  if(key==='daily')return intro(1,true);
  if(key==='loadout'){if(loadout.has(value))loadout.delete(value);else if(loadout.size<3)loadout.add(value);else{announce('Choose up to three boosters.');return;}return intro(config.level,!!config.daily);}
  if(key==='start'&&view==='intro')return start();
  if(key==='retry'){track('level_replayed',{level:config.level});return intro(config.level,!!config.daily);}
  if(key==='next-level')return intro(config.level+1);
  if(key==='leave')return leave();
  if(key==='confirm-leave'){modal.close();track('level_abandoned',{level:config.level,moves:engine.moves});return renderMap();}
  if(key==='hint'&&!busy){const pair=engine.validMoves()[0];if(pair){pair.forEach(i=>$(`[data-cell="${i}"]`)?.classList.add('hint'));say('A little nudge. You have this!');}return;}
  if(key==='booster'&&!busy&&!used.has(value)&&loadout.has(value)){
    if(value==='moves'){const result=engine.boost('moves',0);if(result.valid){used.add(value);run.boosterCount++;track('booster_used',{kind:value});animate(result);}}else{armed=armed===value?null:value;selected=null;say(armed?`${BOOSTERS[value].name}: choose a tile.`:'Your move!');}
    $('.play-boosters').innerHTML=[...loadout].map(k=>boosterButton(k)).join('');
  }
}
document.addEventListener('click',e=>{const target=e.target.closest('[data-action]');if(target&&!target.disabled)action(target.dataset.action);});
modal.addEventListener('change',e=>{const k=e.target.dataset.setting;if(k){save.settings[k]=e.target.checked;persist();document.body.classList.toggle('reduced',save.settings.reduced);audio.syncMusic();}});
modal.addEventListener('click',e=>{if(e.target===modal&&e.clientX){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();}});
class CrushAudio{
  unlock(){try{if(!this.ctx){const C=window.AudioContext||window.webkitAudioContext;if(C)this.ctx=new C();}if(this.ctx?.state==='suspended')this.ctx.resume();this.syncMusic();}catch{}}
  tone(freq,duration=.12,volume=.04,music=false){if(!this.ctx||(!music&&!save.settings.sound))return;const t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type='sine';o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(freq*1.13,t+duration);g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(volume,t+.012);g.gain.exponentialRampToValueAtTime(.001,t+duration);o.connect(g).connect(this.ctx.destination);o.start(t);o.stop(t+duration+.01);}
  pop(combo,special){this.tone(420+combo*90,special?.25:.11);}
  win(){[523,659,784,1046].forEach((f,i)=>setTimeout(()=>this.tone(f,.3),i*110));}
  syncMusic(){clearInterval(this.music);this.music=null;if(!this.ctx||!save.settings.music||document.hidden)return;let step=0;const melody=[262,330,392,330,294,349,440,349];this.music=setInterval(()=>this.tone(melody[step++%8],.75,.012,true),850);}
}
const audio=new CrushAudio();
// QA gets detached values only; gameplay cannot be mutated through this surface.
Object.defineProperty(window,'__CRUSH_QA__',{value:Object.freeze({
  snapshot:()=>structuredClone({view,busy,mode,userId,config,run,board:engine?.board||[],validMoves:engine?.validMoves()||[],moves:engine?.moves??null,score:engine?.score||0,collected:engine?.collected||{},progress:progress(),selected,armed,boosters:[...loadout],usedBoosters:[...used]})
}),writable:false,configurable:false});
document.addEventListener('visibilitychange',()=>audio.syncMusic());
addEventListener('pagehide',()=>{track('session_ended',{duration:Date.now()-openedAt,levelsPlayed:sessionLevels,quitLevel:config?.level||null,view});clearInterval(audio.music);});
if(save.mode){page=Math.floor((progress().unlocked-1)/10);renderMap();}else renderMode();
bridge('ready');
