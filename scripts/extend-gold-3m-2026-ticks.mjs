#!/usr/bin/env node
/**
 * Extend 2026 Dukascopy m1-derived OHLC archive with public Dukascopy BID
 * ticks (weekly public compressed CSV) after the archived m1 series ends.
 *
 * Gaps/synthetic quotes are not filled. Process tick gzip in streaming mode.
 * Source: https://github.com/Touhid-HZ/xauusd-tick-data-2026
 * Weeks 42-47 through 2026-11-22; metadata records actual last tick.
 */
import { readFile,writeFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import readline from 'node:readline';
const folder='data/gold-3m-research/';
const read=async minutes=>{
  const s=await readFile(folder+'xauusd-bid-m'+minutes+'-2026.csv','utf8');
  const ls=s.trim().split('\n');
  if(ls[0]!=='timestamp,open,high,low,close,volume')throw Error('Unexpected existing m'+minutes+' CSV');
  return {ls,last:Number(ls.at(-1).split(',')[0])};
};
const [m3,m15]=await Promise.all([read(3),read(15)]);
const start=Math.max(m3.last+180000,m15.last+900000);
if(start<Date.UTC(2026,9,1)||start>Date.UTC(2026,10,23))throw Error('Unexpected source archive cutoff '+new Date(start));
const root='https://raw.githubusercontent.com/Touhid-HZ/xauusd-tick-data-2026/main/data/tick/';
const candle3=[],candle15=[];
let agg3=null,agg15=null,minute=null;
let firstTick=NaN,lastTick=NaN;
let ticks=0,minutes=0,skipped=0,skippedOld=0;
function mk(time,bid){return{time,open:bid,high:bid,low:bid,close:bid,volume:0}}
function add(a,time,price){
  if(!a)return mk(time,price);
  a.high=Math.max(a.high,price);a.low=Math.min(a.low,price);
  a.close=price;return a;
}
const csv=c=>[c.time,c.open,c.high,c.low,c.close,c.volume].join(',');
function complete3(){if(agg3)candle3.push(csv(agg3));}
function complete15(){if(agg15)candle15.push(csv(agg15));}
function completeMinute(){
  if(!minute)return;
  const t3=Math.floor(minute.time/180000)*180000;
  const t15=Math.floor(minute.time/900000)*900000;
  if(agg3?.time!==t3){complete3();agg3=null;}
  if(agg15?.time!==t15){complete15();agg15=null;}
  const p=minute;
  if(!agg3)agg3={...p,time:t3};
  else {agg3.high=Math.max(agg3.high,p.high);agg3.low=Math.min(agg3.low,p.low);agg3.close=p.close;}
  if(!agg15)agg15={...p,time:t15};
  else {agg15.high=Math.max(agg15.high,p.high);agg15.low=Math.min(agg15.low,p.low);agg15.close=p.close;}
  minutes++;
}
for(let week=42;week<=47;week++){
  const name='XAUUSD_2026_w'+String(week).padStart(2,'0')+'.csv.gz';
  const url=root+name;
  let resp;
  for(let attempt=0;attempt<3;attempt++){
    resp=await fetch(url,{headers:{'User-Agent':'pine-backtest-studio-personal-gold-study'}});
    if(resp.ok)break;
    await new Promise(res=>setTimeout(res,(attempt+1)*1000));
  }
  if(!resp.ok||!resp.body)throw Error('Cannot download '+name+' '+resp.status);
  const stream=Readable.fromWeb(resp.body).pipe(createGunzip());
  const lines=readline.createInterface({input:stream,crlfDelay:Infinity});
  let weekly=0,weekRetained=0;
  for await (const line of lines){
    if(!line.trim()||line.startsWith('timestamp,'))continue;
    const p=line.split(',');
    const t=Date.parse(p[0].replace(' ','T')+'Z');
    const bid=Number(p[2]);
    if(!Number.isFinite(t)||!Number.isFinite(bid)||bid<=0)throw Error('Bad tick '+name+' '+line.slice(0,100));
    if(t<start){skippedOld++;continue;}
    if(Number.isFinite(lastTick)&&t<lastTick)throw Error('Tick chronology violation '+name);
    const day=new Date(t).getUTCDay();
    if(day===6){skipped++;continue;}
    if(!Number.isFinite(firstTick))firstTick=t;
    lastTick=t;
    ticks++;weekly++;weekRetained++;
    const m=Math.floor(t/60000)*60000;
    if(minute?.time!==m){completeMinute();minute=null;}
    minute=add(minute,m,bid);
  }
  console.log('2026_SUPPLEMENT_WEEK '+JSON.stringify({week,rows:weekly,lastTick:Number.isFinite(lastTick)?new Date(lastTick).toISOString():null}));
}
completeMinute();
complete3();complete15();
if(candle3.length<7000||candle15.length<1300||lastTick<Date.UTC(2026,10,15))
  throw Error('Too little 2026 supplement: '+JSON.stringify({min3:candle3.length,min15:candle15.length,lastTick}));
if(Number(candle3[0].split(',')[0])<start||Number(candle15[0].split(',')[0])<start)throw Error('Supplement overlaps existing candles');
await Promise.all([
  writeFile(folder+'xauusd-bid-m3-2026.csv',m3.ls.join('\n')+'\n'+candle3.join('\n')+'\n'),
  writeFile(folder+'xauusd-bid-m15-2026.csv',m15.ls.join('\n')+'\n'+candle15.join('\n')+'\n')
]);
const raw=JSON.parse(await readFile(folder+'data-meta-2026.json','utf8'));
const extra={
  source:'Dukascopy BID public tick archive (Touhid-HZ/xauusd-tick-data-2026)',
  from:new Date(start).toISOString(),
  through:new Date(lastTick).toISOString(),
  weeks:[42,43,44,45,46,47],
  ticks,m1Bars:minutes,m3Bars:candle3.length,m15Bars:candle15.length,
  skippedUnneededEarlierTicks:skippedOld};
raw.tickSupplement=extra;raw.last=new Date(lastTick).toISOString();
raw.m3Bars+=candle3.length;raw.m15Bars+=candle15.length;
await writeFile(folder+'data-meta-2026.json',JSON.stringify(raw,null,2)+'\n');
console.log('2026_SUPPLEMENT_SUCCESS '+JSON.stringify(extra));
