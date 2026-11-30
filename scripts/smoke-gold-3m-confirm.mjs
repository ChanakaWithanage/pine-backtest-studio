#!/usr/bin/env node
/**
 * Smoke-test full trading calculations of the experimental Gold 3m script.
 * Synthetic prices ONLY for testing PineTS compilation and entry sequencing.
 * These are NOT backtest results.
 */
import { readFileSync } from 'node:fs';
import { runBacktest } from '../src/lib/backtest.ts';
import { DEFAULT_FEES } from '../src/lib/commissions.ts';
const source=readFileSync('samples/gold-breakout-3m-close-confirmed.pine','utf8');
const marker=source.indexOf('// 9. PLOTS & VISUALS');
if(marker<0)throw Error('Missing Pine order/visual separation marker');
let pine=source.slice(0,marker);
pine=pine.replace('initial_capital    = 300,','initial_capital    = 10000,');
const t0=Date.UTC(2024,0,8);
const candles=[];
for(let i=0;i<5*24*20;i++){
  const t=t0+i*180000;
  const brokerHour=new Date(t+3*3600000).getUTCHours();
  const brokerDay=Math.floor((t+3*3600000)/86400000);
  const base=2000+(brokerDay%3)*2;
  const isBreak=brokerHour>=7&&brokerHour<10;
  const p=base+(isBreak?3.7:0.5)*Math.sin((i%480)/15);
  const open=p+Math.sin(i*0.27)*0.15;
  const close=p+Math.sin(i*0.19)*0.15;
  const wick=(i%7===0?1.5:0.45);
  candles.push({time:t,open,high:Math.max(open,close)+wick,low:Math.min(open,close)-wick,close,volume:10});
}
const r=await runBacktest(pine,candles,{pointvalue:1,mincontract:1,mintick:0.01},DEFAULT_FEES);
console.log('SMOKE_GOLD_3M '+JSON.stringify({candles:candles.length,trades:r.trades.length,net:r.netProfit,
  earliestTrade:r.trades[0]?.entryTime,latestTrade:r.trades.at(-1)?.exitTime}));
if(!Number.isFinite(r.netProfit))throw Error('Non-finite PineTS P&L');
