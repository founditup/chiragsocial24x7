import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '../../errors.js';
import { CRAVING_BADGES, MILESTONES, XP_BADGES, type Milestone } from './data.js';

export type Profile = { id:string; quit_types:string[]; daily_count:number; cost_per_day:number|string; reasons:string[]; streak_start:string|null; xp:number; cravings_defeated:number; relapse_count:number; updated_at:string };
const COLS='id,quit_types,daily_count,cost_per_day,reasons,streak_start,xp,cravings_defeated,relapse_count,updated_at';
export const dbError=(message:string)=>new AppError(500,'DATABASE_ERROR',`Database operation failed: ${message}`);
export async function profile(db:SupabaseClient,id:string):Promise<Profile>{const {data,error}=await db.from('qb_profiles').select(COLS).eq('id',id).maybeSingle();if(error)throw dbError(error.message);if(!data)throw new AppError(404,'PROFILE_NOT_FOUND','Complete your profile before using recovery features');return data as Profile;}
export async function increment(db:SupabaseClient,id:string,delta:{xp?:number;cravings?:number;relapses?:number;streak?:string}):Promise<Profile>{for(let n=0;n<5;n++){const p=await profile(db,id);const {data,error}=await db.from('qb_profiles').update({xp:p.xp+(delta.xp??0),cravings_defeated:p.cravings_defeated+(delta.cravings??0),relapse_count:p.relapse_count+(delta.relapses??0),streak_start:delta.streak??p.streak_start,updated_at:new Date().toISOString()}).eq('id',id).eq('updated_at',p.updated_at).select(COLS).maybeSingle();if(error)throw dbError(error.message);if(data)return data as Profile;}throw new AppError(409,'CONCURRENT_UPDATE','Recovery data changed; please retry');}
export function streak(p:Profile,now=new Date()){if(!p.streak_start)return {seconds:0,days:0,start:null};const ms=Date.parse(p.streak_start);const seconds=Number.isFinite(ms)?Math.max(0,Math.floor((now.getTime()-ms)/1000)):0;return {seconds,days:seconds/86400,start:p.streak_start};}
export const num=(v:unknown)=>{const n=Number(v??0);return Number.isFinite(n)?n:0;};
export const round=(n:number,d=0)=>{const f=10**d;return Math.round((n+Number.EPSILON)*f)/f;};
export const saved=(p:Profile,now=new Date())=>round(streak(p,now).days*num(p.cost_per_day),2);
export const life=(p:Profile,now=new Date())=>Math.floor(streak(p,now).days*p.daily_count*(p.quit_types.some(x=>x==='smoking'||x==='vaping')?11:20));
export const level=(xp:number)=>({level:Math.floor(xp/100)+1,xp,xp_in_level:xp%100,xp_for_next:100});
export function current(p:Profile,now=new Date()):Milestone|null{const days=streak(p,now).days;return [...MILESTONES].reverse().find(x=>days>=x.days)??null;}
export function next(p:Profile,now=new Date()){const days=streak(p,now).days;const item=MILESTONES.find(x=>days<x.days);if(!item)return {days:365,title:'Legend Status',icon:'diamond',progress:1,days_left:0};const prev=[...MILESTONES].reverse().find(x=>x.days<=days)?.days??0;return {...item,progress:round(Math.min(1,Math.max(0,(days-prev)/(item.days-prev))),4),days_left:round(item.days-days,2)};}
export function achievements(p:Profile,now=new Date()){const days=streak(p,now).days;return [...MILESTONES.map(x=>({...x,type:'streak',unlocked:days>=x.days})),...CRAVING_BADGES.map(x=>({days:null,...x,type:'craving',unlocked:p.cravings_defeated>=x.count})),...XP_BADGES.map(x=>({days:null,...x,type:'xp',unlocked:p.xp>=x.count}))];}
