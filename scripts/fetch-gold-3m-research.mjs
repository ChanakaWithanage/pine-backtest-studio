#!/usr/bin/env node
/**
 * XAUUSD BID 1m archive -> real 3m and 15m historical OHLC for backtesting.
 *
 * Current Dukascopy jetta endpoint returns HTTP 403 for m1. Use separately
 * archived, actual Dukascopy-node m1 data, published monthly at:
 * https://github.com/kevingtlin/Market-Data-Lab/tree/main/xauusd/bid/m1
 *
 * Source archive holds some forward-filled synthetic zero-range minutes
 * during holidays/weekends. Reject flat repeated-quote minutes and
 * closed-weekend candles rather than treating them as actual trading quotes.
 * No raw market data is committed into our repository or public website.
 *
 * This archived source is not identical to live TradingView or an MT5 broker;
 * report source/cutoff and treat simulation as sensitivity, not audited PnL.
 */
import { mkdir, writeFile } from 'node:fs/promises';
const year=Number(process.argv[2]);
if(!Number.isInteger(year)||year<2003||year>new Date().getUTCFullYear())
  throw Error('Usage: node scripts/fetch-gold-3m-research.mjs YEAR');
const folder='data/gold-3m-research';
await mkdir(folder,{recursive:true});
const base='https://raw.githubusercontent.com/kevingtlin/Market-Data-Lab/main/xauusd/bid/m1';
const columns='timestamp,open,high,low,close,volume\n';
const yearStart=Date.UTC(year,0,1);
const today=new Date();
const currentYear=today.getUTCFullYear();
const monthsCount=year<currentYear?12:today.getUTCMonth()+1;
let missingCurrentMonths=[],loadedMonths=[];
const rawRows=[];
for(let month=1;month<=monthsCount;month++){
  const name='xauusd_bid_m1_'+year+'_'+String(month).padStart(2,'0')+'.csv';
  const url=base+'/'+name;
  let response;
  for(let attempt=0;attempt<3;attempt++){
    response=await fetch(url,{headers:{'User-Agent':'pine-backtest-studio-gold-research'}});
    if(response.ok||response.status===404)break;
    await new Promise(res=>setTimeout(res,500*(attempt+1)));
  }
  if(response.status===404){
    if(year===currentYear){missingCurrentMonths.push(month);continue;}
    throw Error('Historical month missing: '+name);
  }
  if(!response.ok)throw Error('Archive download '+name+' returned '+response.status);
  const text=await response.text();
  if(!text.startsWith('timestamp,open,high,low,close'))throw Error('Unexpected source CSV header '+name+' '+text.slice(0,120));
  const lines=text.trim().split(/\r?\n/).slice(1);
  if(lines.length<10_000)throw Error('Monthly data suspiciously short: '+name+' '+lines.length);
  loadedMonths.push({month,rows:lines.length,first:lines[0].split(',')[0],last:lines.at(-1).split(',')[0]});
  for(const line of lines)rawRows.push(line);
  console.log('ARCHIVE_MONTH '+JSON.stringify({year,month,rows:lines.length,bytes:text.length}));
}
if(loadedMonths.length<(year===currentYear?8:12))throw Error('Not enough archived months '+year+' '+loadedMonths.length);
const rounding=x=>Number(x.toFixed(6));
const m3=[],m15=[];
let previous=NaN,previousRawClose=NaN,rawCount=0,filteredCount=0;
let closedWeekend=0,repeatedUnchanged=0;
let current3=null,current15=null,incomplete3=0,incomplete15=0;
let firstRetained=NaN,lastRetained=NaN,lastSeen=NaN;
const yearEnd=Date.UTC(year+1,0,1);
function update(current,p,t){
  if(!current)return{time:t,open:p.open,high:p.high,low:p.low,close:p.close,volume:p.volume,bars:1};
  current.high=Math.max(current.high,p.high);
  current.low=Math.min(current.low,p.low);
  current.close=p.close;
  current.volume+=p.volume;
  current.bars++;
  return current;
}
function out(c){return[c.time,rounding(c.open),rounding(c.high),rounding(c.low),rounding(c.close),rounding(c.volume)].join(',')}
function append3(){if(!current3)return;m3.push(out(current3));if(current3.bars<3)incomplete3++;}
function append15(){if(!current15)return;m15.push(out(current15));if(current15.bars<15)incomplete15++;}
for(const line of rawRows){
  const fields=line.split(',');
  const [t,open,high,low,close]=fields.map(Number);
  if(![t,open,high,low,close].every(Number.isFinite)||t<yearStart||t>=yearEnd||
    high<Math.max(open,close,low)||low>Math.min(open,close,high)||
    (Number.isFinite(lastSeen)&&t<=lastSeen))throw Error('Bad archive candle '+year+' '+line);
  lastSeen=t;rawCount++;
  // Reject non-trading weekend periods (allow earliest Sunday session from
  // 21:00 UTC to avoid excluding a valid DST-dependent market opening).
  const date=new Date(t),day=date.getUTCDay(),hour=date.getUTCHours();
  const isWeekend=day===6||(day===0&&hour<21)||(day===5&&hour>=22);
  const isUnchanged=(open===high&&high===low&&low===close&&open===previousRawClose);
  previousRawClose=close;
  if(isWeekend){closedWeekend++;continue;}
  if(isUnchanged){repeatedUnchanged++;continue;}
  if(!Number.isFinite(firstRetained))firstRetained=t;
  lastRetained=t;filteredCount++;
  const p={open,high,low,close,volume:0};
  const t3=Math.floor(t/180000)*180000,t15=Math.floor(t/900000)*900000;
  if(!current3||current3.time!==t3){append3();current3=null;}
  if(!current15||current15.time!==t15){append15();current15=null;}
  current3=update(current3,p,t3);
  current15=update(current15,p,t15);
}
append3();append15();
if(m3.length<65_000||m15.length<13_000)throw Error('Insufficient tradeable m1 data '+year+' m3='+m3.length+' m15='+m15.length);
await Promise.all([
  writeFile(folder+'/xauusd-bid-m3-'+year+'.csv',columns+m3.join('\n')+'\n'),
  writeFile(folder+'/xauusd-bid-m15-'+year+'.csv',columns+m15.join('\n')+'\n')
]);
const info={year,provider:'Dukascopy (third-party public monthly archive)',
  archive:'https://github.com/kevingtlin/Market-Data-Lab/tree/main/xauusd/bid/m1',
  months:loadedMonths,missingCurrentMonths,
  first:new Date(firstRetained).toISOString(),last:new Date(lastRetained).toISOString(),
  rawMinutes:rawCount,retainedActiveMinutes:filteredCount,
  closedWeekendMinutes:closedWeekend,repeatedUnchangedMinutes:repeatedUnchanged,
  m3Bars:m3.length,m15Bars:m15.length,
  incompleteM3Groups:incomplete3,incompleteM15Groups:incomplete15};
await writeFile(folder+'/data-meta-'+year+'.json',JSON.stringify(info,null,2)+'\n');
console.log('ARCHIVE_M1_SUCCESS '+JSON.stringify({...info,months:info.months.map(m=>m.month)}));
