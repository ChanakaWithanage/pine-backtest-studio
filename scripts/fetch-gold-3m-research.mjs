#!/usr/bin/env node
/**
 * Download real Dukascopy 1-minute XAUUSD BID candles for a selected calendar
 * year and aggregate into exact UTC-aligned 3-minute and 15-minute OHLC feeds.
 *
 * For an entry executed after a 3m *CLOSE*, 15m-only OHLC cannot show when a
 * valid 3m breakout occurred. This avoids falsely treating wick touches as
 * confirmed closes.
 *
 * No generated market data is committed to Git; runner artifact is CSV
 * research output, subject to provider's data terms.
 */
import { spawn } from 'node:child_process';
import { mkdir, readFile, stat, writeFile, open } from 'node:fs/promises';
import readline from 'node:readline';
import { createReadStream } from 'node:fs';
const year=Number(process.argv[2]||'');
if(!Number.isInteger(year)||year<2003||year>new Date().getUTCFullYear())throw Error('Usage: node scripts/fetch-gold-3m-research.mjs YEAR');
const folder='data/gold-3m-research';
await mkdir(folder,{recursive:true});
const start=year+'-01-01';
const now=new Date();
const end=year===now.getUTCFullYear()
  ?new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()+1)).toISOString().slice(0,10)
  :(year+1)+'-01-01';
const file='xauusd-bid-m1-'+year+'.csv';
const args=[
  '--no-install','dukascopy-node','-i','xauusd',
  '-from',start,'-to',end,'-t','m1','-p','bid','-f','csv','-v',
  '-dir',folder,'-fn',file.replace('.csv',''),
  '--batch-size','12','--batch-pause','250','--retries','5',
  '--request-interval','45','--waf-mode','off'
];
await new Promise((resolve,reject)=>{
  const child=spawn('npx',args,{shell:process.platform==='win32',stdio:['ignore','pipe','pipe']});
  const t0=Date.now();
  const deadline=Date.now()+25*60*1000;
  let errors='';
  console.log('DOWNLOAD_M1 '+JSON.stringify({year,start,end,args}));
  const ticker=setInterval(()=>{
    if(Date.now()>deadline){child.kill('SIGKILL');clearInterval(ticker);}
    else if(Date.now()-t0>30_000){console.log('M1_STILL_DOWNLOADING '+JSON.stringify({year,seconds:Math.round((Date.now()-t0)/1000)}));}
  },30_000);
  for(const stream of [child.stdout,child.stderr])stream?.on('data',chunk=>{
    const s=String(chunk);
    if(/error|fail|403|429|timeout/i.test(s))errors=s.slice(-1500);
    if(process.env.GOLD_M1_VERBOSE==='1')process.stdout.write('['+year+'] '+s);
  });
  child.on('error',e=>{clearInterval(ticker);reject(e);});
  child.on('close',code=>{clearInterval(ticker);code===0?resolve():reject(Error('Dukascopy m1 '+year+' failed code '+code+' '+errors));});
});
const path=folder+'/'+file;
const size=(await stat(path)).size;
if(size<4_000_000||size>200_000_000)throw Error('Suspicious 1m history size '+year+' '+size);
const round=n=>Number(n.toFixed(6));
const maxFileTime=Date.parse(end);
const minFileTime=Date.parse(start);
let prev=NaN,count=0,gaps=0,oneMinuteMissing=0;
let current3=null,current15=null,seen3=0,seen15=0,incomplete3=0,incomplete15=0;
let first3=NaN,first15=NaN,last3=NaN,last15=NaN;
const m3=[],m15=[];
function update(current,point){
  if(!current)return {time:point.t,open:point.o,high:point.h,low:point.l,close:point.c,volume:point.v,bars:1};
  current.high=Math.max(current.high,point.h);
  current.low=Math.min(current.low,point.l);
  current.close=point.c;
  current.volume+=point.v;
  current.bars++;
  return current;
}
function csvCandle(c){
  return [c.time,round(c.open),round(c.high),round(c.low),round(c.close),round(c.volume)].join(',');
}
function append3(){if(!current3)return;m3.push(csvCandle(current3));seen3++;if(current3.bars<3)incomplete3++;if(!Number.isFinite(first3))first3=current3.time;last3=current3.time;}
function append15(){if(!current15)return;m15.push(csvCandle(current15));seen15++;if(current15.bars<15)incomplete15++;if(!Number.isFinite(first15))first15=current15.time;last15=current15.time;}
const input=readline.createInterface({input:createReadStream(path),crlfDelay:Infinity});
for await (const line of input){
  if(!line.trim()||line.startsWith('timestamp,'))continue;
  const fields=line.split(',');
  const [t,o,h,l,c,v]=fields.map(Number);
  if([t,o,h,l,c,v].some(x=>!Number.isFinite(x)) ||t<minFileTime||t>=maxFileTime ||
     o<=0||h<Math.max(o,l,c)||l>Math.min(o,h,c)||Number.isFinite(prev)&&t<=prev){
    throw Error('Invalid, unsorted, or out-of-bounds m1 candle in '+year+' at '+line);
  }
  if(Number.isFinite(prev)&&t-prev>60_000){gaps++;oneMinuteMissing+=Math.round((t-prev)/60_000)-1;}
  prev=t;count++;
  const p={t,o,h,l,c,v};
  const t3=Math.floor(t/180_000)*180_000;
  const t15=Math.floor(t/900_000)*900_000;
  if(!current3||current3.time!==t3){append3();current3=null;}
  if(!current15||current15.time!==t15){append15();current15=null;}
  current3=update(current3,{...p,t:t3});
  current15=update(current15,{...p,t:t15});
}
append3();append15();
const yearFraction=(maxFileTime-minFileTime)/(Date.UTC(year+1,0,1)-Date.UTC(year,0,1));
if(count<Math.floor(280_000*yearFraction)||seen3<Math.floor(90_000*yearFraction)||seen15<Math.floor(18_000*yearFraction))throw Error('Insufficient Dukascopy m1/3m/15m '+year+' '+count+' '+seen3+' '+seen15);
const header='timestamp,open,high,low,close,volume\n';
await Promise.all([
  writeFile(folder+'/xauusd-bid-m3-'+year+'.csv',header+m3.join('\n')+'\n'),
  writeFile(folder+'/xauusd-bid-m15-'+year+'.csv',header+m15.join('\n')+'\n')
]);
const meta={year,from:start,toExclusive:end,priceType:'BID',source:'Dukascopy m1',
  minuteCandles:count,threeMinuteCandles:seen3,fifteenMinuteCandles:seen15,
  missingMinutes:oneMinuteMissing,gapCount:gaps,
  incompleteThreeMinuteGroups:incomplete3,incompleteFifteenMinuteGroups:incomplete15,
  firstThreeMin:new Date(first3).toISOString(),lastThreeMin:new Date(last3).toISOString(),
  firstFifteenMin:new Date(first15).toISOString(),lastFifteenMin:new Date(last15).toISOString()};
await writeFile(folder+'/data-meta-'+year+'.json',JSON.stringify(meta,null,2)+'\n');
console.log('DOWNLOAD_M1_SUCCESS '+JSON.stringify(meta));
