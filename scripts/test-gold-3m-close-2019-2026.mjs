#!/usr/bin/env node
/**
 * Apples-to-apples Gold 3m close-confirmation study:
 * - baseline: exact original breakout wick/stop orders on 15-minute candles
 * - wick3m:    original wick/stop entries executed on 3-minute candles
 * - close3m:   first completed 3-minute candle closes beyond range, then
 *              market entry at next 3-minute bar open.
 *
 * Both 3m variants use the SAME Dukascopy 1m->3m aggregated dataset. The
 * reference 15m bars are aggregated from exactly the same Dukascopy m1 feed.
 * Fixed GMT+3, one unit, zero separate commissions, 15 ticks execution
 * slippage ($0.15 each side, 0.30 total round trip).
 *
 * Run principal $10k margin-neutral scenario for all variants and the
 * script's literal $300 original balance for baseline15 and close3m.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { parseCsv } from '../src/lib/csv.ts';
import { runBacktest } from '../src/lib/backtest.ts';
import { DEFAULT_FEES } from '../src/lib/commissions.ts';
const year=Number(process.argv[2]);
if(!Number.isInteger(year)||![2019,2021,2022,2026].includes(year))throw Error('Usage: node scripts/test-gold-3m-close-2019-2026.mjs YEAR (2019, 2021, 2022 or 2026)');
const base='data/gold-3m-research/';
const m3=parseCsv(readFileSync(base+'xauusd-bid-m3-'+year+'.csv','utf8'),250000);
const m15=parseCsv(readFileSync(base+'xauusd-bid-m15-'+year+'.csv','utf8'));
const orig=readFileSync('research/gold-mt5-original-2026.pine','utf8');
const revised=readFileSync('samples/gold-breakout-3m-close-confirmed.pine','utf8');
const plotMarker='// 9. PLOTS & VISUALS';
const oIdx=orig.indexOf(plotMarker),rIdx=revised.indexOf(plotMarker);
if(oIdx<0||rIdx<0)throw Error('Unexpected original or revised Pine source sections');
const oCode=orig.slice(0,oIdx),rCode=revised.slice(0,rIdx);
for(const check of ['slippage           = 15,','commission_value   = 0.0,',
  'margin_long        = 5,','slPctInput = input.float(1.0,',
  'tzInput = input.string("GMT+3",','rangeFromInput = input.int(0,',
  'rangeToInput = input.int(7,','closeHourInput = input.int(20,']){
  if(!oCode.includes(check)||!rCode.includes(check))throw Error('Mismatch in original/revised source settings '+check);
}
const replaceOnce=(s,from,to)=>{
  if(s.split(from).length!==2)throw Error('Cannot replace Pine input '+from);
  return s.replace(from,to);
};
const toCapital=(s,c)=>replaceOnce(s,'initial_capital    = 300,','initial_capital    = '+c+',');
const oWick3=replaceOnce(rCode,'entryModeInput = input.string(ENTRY_3M,','entryModeInput = input.string(ENTRY_WICK,');
const scenarios=[
  {mode:'original15',capital:10000,script:oCode,candles:m15},
  {mode:'wick3m',capital:10000,script:oWick3,candles:m3},
  {mode:'confirmed3m',capital:10000,script:rCode,candles:m3},
  {mode:'original15',capital:300,script:oCode,candles:m15},
  {mode:'confirmed3m',capital:300,script:rCode,candles:m3}
];
const results=[];
const startAt=Date.now();
for(const scenario of scenarios){
  const started=Date.now();
  const code=toCapital(scenario.script,scenario.capital);
  const feed=scenario.candles;
  console.log('SCENARIO_START '+JSON.stringify({year,mode:scenario.mode,capital:scenario.capital,
    candleCount:feed.length,first:new Date(feed[0].time).toISOString(),last:new Date(feed.at(-1).time).toISOString()}));
  const res=await runBacktest(code,feed,{pointvalue:1,mincontract:1,mintick:0.01},DEFAULT_FEES);
  const realized=res.trades;
  const wins=realized.filter(t=>t.profit>0).length;
  const grossWins=realized.reduce((n,t)=>n+Math.max(0,t.profit),0);
  const grossLosses=realized.reduce((n,t)=>n+Math.max(0,-t.profit),0);
  const row={
    year,mode:scenario.mode,capital:scenario.capital,
    bars:feed.length,net:+res.netProfit.toFixed(2),
    maxDrawdown:+res.maxDrawdown.toFixed(2),
    maxDrawdownPercent:res.maxDrawdownPercent,
    winRate:+res.winRate.toFixed(2),
    profitFactor:res.profitFactor===null?null:+res.profitFactor.toFixed(4),
    trades:realized.length,
    longs:realized.filter(x=>x.direction==='Long').length,
    shorts:realized.filter(x=>x.direction==='Short').length,
    grossProfit:+grossWins.toFixed(2),
    grossLoss:+grossLosses.toFixed(2),
    wins,losses:realized.length-wins,
    averageProfit:realized.length?+(res.netProfit/realized.length).toFixed(4):null,
    commission:+(res.fees.closedTradeCommissions+res.fees.openTradeEntryCommissions).toFixed(2),
    durationSeconds:Math.round((Date.now()-started)/1000),
    first:new Date(feed[0].time).toISOString(),last:new Date(feed.at(-1).time).toISOString(),
    tradesByExit:realized.map(t=>({entry:t.entryTime,exit:t.exitTime,dir:t.direction,
      entryPrice:t.entryPrice,exitPrice:t.exitPrice,pnl:+t.profit.toFixed(2)}))
  };
  if(row.commission!==0||!Number.isFinite(row.net))throw Error('Unexpected commissions or invalid PnL');
  results.push(row);
  console.log('SCENARIO_RESULT '+JSON.stringify({...row,tradesByExit:undefined}));
  if(global.gc)global.gc();
}
const output='data/gold-3m-research/results/';
mkdirSync(output,{recursive:true});
writeFileSync(output+'compare-3m-close-'+year+'.json',JSON.stringify({
  year,comparison:'original 15m wick vs 3m wick vs 3m confirmed close',
  dataSource:'Dukascopy BID 1m aggregated into m3/m15',
  timezone:'Fixed GMT+3',spreadTotalPerTrade:0.3,commission:0,qty:1,
  notes:'2019/2021/2022 full calendar years; 2026 YTD. 10k balance neutralizes margin gating; 300 replicates original strategy initial capital.',
  results},null,2)+'\n');
const cols=['year','mode','initial_capital','bars','trades','net_usd','max_dd_usd','win_rate_pct',
  'profit_factor','gross_profit','gross_loss','longs','shorts','commission','first_utc','last_utc'];
writeFileSync(output+'compare-3m-close-'+year+'.csv',
  [cols.join(','),...results.map(r=>[r.year,r.mode,r.capital,r.bars,r.trades,r.net,r.maxDrawdown,
    r.winRate,r.profitFactor,r.grossProfit,r.grossLoss,r.longs,r.shorts,
    r.commission,r.first,r.last].join(','))].join('\n')+'\n');
console.log('YEAR_COMPARISON_FINISHED '+JSON.stringify({year,elapsedSeconds:Math.round((Date.now()-startAt)/1000),
  comparisons:results.map(r=>({mode:r.mode,capital:r.capital,net:r.net,DD:r.maxDrawdown,trades:r.trades}))}));
