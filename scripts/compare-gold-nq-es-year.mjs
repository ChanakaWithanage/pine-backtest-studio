#!/usr/bin/env node
/**
 * Same original user-supplied Gold Breakout 15M Pine v1.1.0 order rules
 * on CME futures NQ, ES and GC across 2022–2026 through July 31 UTC.
 *
 * Three NON-OPTIMIZED session scenarios:
 *  A original fixed GMT+3 hours 00:00–07:00, exit 20:00 GMT+3
 *  B CME Globex 18:00–01:00 New York, exit 14:00 New York,
 *    implemented by DST-aware brokerClock = New York + 6h.
 *  C US RTH opening-range 09:30–10:00 New York, exit 16:00 New York,
 *    implemented with a minor 09:30 start condition in the original logic.
 *
 * Execution: 1 whole E-mini NQ/ES or GC future contract, $1M SIMULATED
 * reference capital to avoid artificial 5% Pine margin rejections,
 * 1 tick adverse slippage PER FILL, $2.50 cash commission PER FILL.
 *
 * This is not a claim that CME futures price history == gold spot history.
 * Roll gaps, holidays, fills and exact contract rollover differ.
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { parseCsv } from '../src/lib/csv.ts';
import { runBacktest } from '../src/lib/backtest.ts';
import { DEFAULT_FEES } from '../src/lib/commissions.ts';
const original=readFileSync('research/gold-mt5-original-2026.pine','utf8');
const idx=original.indexOf('// 9. PLOTS & VISUALS');
if(idx<0)throw Error('Original Pine source changes layout');
const source=original.slice(0,idx);
const required=[
 'initial_capital    = 300,','commission_value   = 0.0,',
 'slippage           = 15,','tzModeInput = input.string(TZ_MODE_FIXED,',
 'tzInput = input.string("GMT+3",','NY7_SHIFT_MS  = 7 * 3600000',
 'rangeFromInput = input.int(0,','rangeToInput = input.int(7,',
 'closeHourInput = input.int(20,','slPctInput = input.float(1.0,',
 'sizeModeInput = input.string(SIZE_FIXED,',
 'bool inRange  = barHour >= rangeFromInput and barHour < rangeToInput',
 'strategy.entry("Long"','strategy.entry("Short"',
 'strategy.close_all(comment = "Time exit "'
];
for(const r of required)if(!source.includes(r))throw Error('Source order assumptions differ: '+r);
function replaceOnce(s,a,b){const count=s.split(a).length-1;if(count!==1)throw Error('Expected one '+a+' got '+count);return s.replace(a,b);}
const withCosts=replaceOnce(
  replaceOnce(
   replaceOnce(source,'initial_capital    = 300,','initial_capital    = 1000000,'),
   'commission_value   = 0.0,','commission_value   = 2.5,'
  ),'slippage           = 15,','slippage           = 1,');
const configs=[];
configs.push({id:'gold_unchanged_GMT3',from:'00:00 GMT+3',to:'07:00 GMT+3',close:'20:00 GMT+3',code:withCosts});
const exchange=replaceOnce(replaceOnce(replaceOnce(withCosts,
 'tzModeInput = input.string(TZ_MODE_FIXED,','tzModeInput = input.string(TZ_MODE_NY7,'),
 'NY7_SHIFT_MS  = 7 * 3600000','NY7_SHIFT_MS  = 6 * 3600000'),
 'TZ_MODE_NY7   = "New York + 7h"','TZ_MODE_NY7   = "New York + 6h CME"');
configs.push({id:'cme_overnight_18to01',from:'18:00 ET (prior day)',to:'01:00 ET',close:'14:00 ET',code:exchange});
let rth=replaceOnce(withCosts,'tzInput = input.string("GMT+3",','tzInput = input.string("America/New_York",');
rth=replaceOnce(rth,'rangeFromInput = input.int(0,','rangeFromInput = input.int(9,');
rth=replaceOnce(rth,'rangeToInput = input.int(7,','rangeToInput = input.int(10,');
rth=replaceOnce(rth,'closeHourInput = input.int(20,','closeHourInput = input.int(16,');
rth=replaceOnce(rth,
 'bool inRange  = barHour >= rangeFromInput and barHour < rangeToInput',
 'bool inRange  = (barHour > rangeFromInput or (barHour == rangeFromInput and minute(barTime, calcTz) >= 30)) and barHour < rangeToInput');
configs.push({id:'us_morning_0930to1000',from:'09:30 ET',to:'10:00 ET',close:'16:00 ET',code:rth});
const contracts=[
  {symbol:'nq',title:'CME E-mini Nasdaq-100 NQ',pointvalue:20,mintick:0.25},
  {symbol:'es',title:'CME E-mini S&P 500 ES',pointvalue:50,mintick:0.25},
  {symbol:'gc',title:'COMEX Gold Futures GC',pointvalue:100,mintick:0.1}
];
const years=[Number(process.env.FUTURES_RESEARCH_YEAR)];
if(!Number.isInteger(years[0])||years[0]<2022||years[0]>2026)throw Error('Set FUTURES_RESEARCH_YEAR=2022..2026');
const base='data/futures-research/';
const meta=JSON.parse(readFileSync(base+'manifest.json','utf8'));
const rows=[];
const output=base+'results/';
mkdirSync(output,{recursive:true});
console.log('FUTURES_COMPARISON_START '+JSON.stringify({
  years,cutoff2026:'2026-07-31 23:59 UTC',sessionConfigs:configs.map(({code,...x})=>x),
  contractSettings:contracts,capital:1_000_000,unit:1,
  stop:'1% entry',exit:'SL or time close only',commission:2.5,
  slippageTicksPerExecution:1,combinedTradeSlippageTicks:2,
  note:'Contract roll artifacts possible. Broker margin differs from Pine 5%.'
}));
for(const year of years){
 for(const c of contracts){
  const feed=parseCsv(readFileSync(base+c.symbol+'-15m-'+year+'.csv','utf8'));
  const m=meta.bySymbol.find(x=>x.symbol===c.symbol&&x.year===year);
  if(!m||m.output15mBars!==feed.length)throw Error('Manifest invalid for '+year+' '+c.symbol);
  const contract={pointvalue:c.pointvalue,mintick:c.mintick,mincontract:1};
  for(const config of configs){
   const started=Date.now();
   console.log('FUTURES_TESTING '+JSON.stringify({year,symbol:c.symbol,config:config.id,bars:feed.length}));
   const res=await runBacktest(config.code,feed,contract,DEFAULT_FEES);
   const commission=+(res.fees.closedTradeCommissions+res.fees.openTradeEntryCommissions).toFixed(2);
   const grossProfit=+res.grossProfit.toFixed(2);
   const grossLoss=+res.grossLoss.toFixed(2);
   const row={
    year,symbol:c.symbol,asset:c.title,session:config.id,
    from:config.from,to:config.to,close:config.close,
    bars:feed.length,partialYear:year===2026,
    first:new Date(feed[0].time).toISOString(),
    last:new Date(feed.at(-1).time).toISOString(),
    initialCapital:1_000_000,
    contractsTraded:1,pointValue:c.pointvalue,tickSize:c.mintick,
    commissionPerSide:2.5,slippageTicksPerExecution:1,
    tradeCount:res.trades.length,net:+res.netProfit.toFixed(2),
    maxDrawdown:+res.maxDrawdown.toFixed(2),
    maxDrawdownPercent:res.maxDrawdownPercent,
    profitFactor:res.profitFactor===null?null:+res.profitFactor.toFixed(4),
    winRate:+res.winRate.toFixed(2),commission,grossProfit,grossLoss,
    openTrades:res.openTrades,
    elapsedSeconds:Math.round((Date.now()-started)/1000)
   };
   if(!Number.isFinite(row.net)||!Number.isFinite(row.maxDrawdown)||row.tradeCount<30||commission<0)
    throw Error('Unexpected strategy results '+JSON.stringify(row));
   rows.push(row);
   console.log('FUTURES_RESULT '+JSON.stringify(row));
   if(global.gc)global.gc();
  }
 }
}
writeFileSync(output+'futures-gold-original-'+years[0]+'.json',JSON.stringify({contracts,years,
 data:meta,configs:configs.map(({code,...r})=>r),
 originalPineSource:'research/gold-mt5-original-2026.pine (order logic retained; visuals removed)',
 initialCapital:1_000_000,oneContractPerTrade:true,
 commissionPerSide:2.5,slippageTicksPerSide:1,stopPct:1,
 rows},null,2)+'\n');
const col=['year','symbol','session','partial_year','bars','trades','net_usd','max_dd_usd',
'profit_factor','win_rate_percent','gross_profit','gross_loss','commission',
'pointvalue_usd_per_index_point','mintick','first_utc','last_utc'];
writeFileSync(output+'futures-gold-original-'+years[0]+'.csv',
 [col.join(','),...rows.map(r=>[
 r.year,r.symbol,r.session,r.partialYear,r.bars,r.tradeCount,r.net,r.maxDrawdown,
 r.profitFactor??'',r.winRate,r.grossProfit,r.grossLoss,r.commission,
 r.pointValue,r.tickSize,r.first,r.last].join(','))].join('\n')+'\n');
console.log('FUTURES_ALL_COMPLETE '+JSON.stringify({rows:rows.length,
 totals:contracts.flatMap(c=>configs.map(cfg=>({symbol:c.symbol,session:cfg.id,
  years:rows.filter(r=>r.symbol===c.symbol&&r.session===cfg.id).length,
  net:rows.filter(r=>r.symbol===c.symbol&&r.session===cfg.id).reduce((s,r)=>s+r.net,0).toFixed(2)
 })))
}));
