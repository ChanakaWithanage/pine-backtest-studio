# Gold Breakout 15M — five-year NQ, ES, GC futures comparison

## Executive conclusion

This is an exploratory, historically simulated answer to whether the user's original **Gold Breakout 15M v1.1.0** range breakout/time exit can transfer to **CME NQ and ES**.

**The same candle interval (15 minutes) can be retained, but the market-session hours are NOT universally transferable.** The original 00:00–07:00 range and 20:00 forced close in **fixed GMT+3** produced strong returns on GC futures, but only a weak long-run result on NQ and a loss on ES. The modified US regular-session 09:30–10:00 ET opening-range test performed better on NQ and ES across this historical sample, but failed on GC futures.

None of these differences prove a live trading edge, and the session variants are not identical strategies.

## Precise conditions

- Data source: public repository [TamaraKGreen/nq-futures-stats-research](https://github.com/TamaraKGreen/nq-futures-stats-research) with 1-minute raw NQ continuous front-month history and ES/GC 1-minute futures exports, resampled to 15-minute UTC OHLC. Continuous futures roll gaps can affect results, particularly near expiry. ES/GC back-adjustment conventions are unverified.
- Test years: **2022, 2023, 2024, 2025** complete; **2026 only through July 31 UTC**, the latest common available ES/GC futures data. The latter period is NOT the whole of 2026, and subsequent market events are not represented.
- Instrument: **NQ** CME E-mini Nasdaq-100 contract ($20 per index point, 0.25-point tick), **ES** CME E-mini S&P 500 ($50/point, 0.25 tick), **GC** COMEX gold futures ($100 per gold-price point, 0.10 tick).
- Pine: source `research/gold-mt5-original-2026.pine`; actual strategy order/sizing logic retained, except required session clock modifications noted below, and its Pine visual/dashboard bridge trimmed. One breakout per day; both long and short stop orders (first fill cancels other); default **1% stop-loss**; **no take-profit**; forced time exit. Fixed position **one full futures contract**.
- Costs: slippage **one native futures tick per fill** (two ticks round trip) and **$2.50 cash commission per side**. Hence approximately **$15 round trip NQ**, **$30 ES**, **$25 GC** on a closed trade (subject to separate unfavorable gap fills). Do not copy gold's 15-tick slippage at $0.01/tick directly to futures.
- Simulated reference balance: **$1,000,000 starting capital in EVERY separate calendar year** with default Pine 5% margin model. This avoids artificial capital rejections; it does not recommend funding an account with that amount or imply 1 contract risks 1% of this reference balance. Trade P&L is for **one contract**.
- Each year was backtested independently with a newly reset account. The five-year combined net is the **sum of annual results**, not one compounded 5-year equity simulation, and worst annual DD is not the full-period peak-to-trough drawdown.

### Entry session alternatives tested

| Research mode | Range | Trading starts | Forced close | Change to original |
|---|---|---|---|---|
| Original fixed GMT+3 | 00:00–07:00 GMT+3 | 07:00 GMT+3 | 20:00 GMT+3 | No hour changes |
| CME overnight | 18:00–01:00 NY (crosses midnight) | 01:00 NY | 14:00 NY | DST-aware artificial broker clock = NY +6h, seven-hour range preserved |
| US RTH morning | 09:30–10:00 NY | 10:00 NY | 16:00 NY | Adds **:30** start condition and changes range length to 30 minutes |

The original script's **integer-hour inputs cannot express 09:30–10:00** and disallow a range start hour later than end. The CME overnight/RTH modes require script modifications before practical TradingView deployment.

## Five-year summary by asset and session

| Asset | Session | Total net (one full futures contract) | Aggregate PF | Profitable years | Worst annual maximum DD | Trades |
|---|---|---:|---:|---:|---:|---:|
| NQ | Gold fixed GMT+3 00:00–07:00 / 20:00 | +$33,150.00 | 1.022 | 3/5 | $79,937.50 | 1171 |
| NQ | CME 18:00–01:00 ET / 14:00 | −$35,755.00 | 0.978 | 2/5 | $81,227.50 | 1170 |
| NQ | US RTH 09:30–10:00 ET / 16:00 | +$177,025.00 | 1.140 | 4/5 | $72,177.50 | 1176 |
| ES | Gold fixed GMT+3 00:00–07:00 / 20:00 | −$72,785.00 | 0.913 | 2/5 | $46,960.00 | 1172 |
| ES | CME 18:00–01:00 ET / 14:00 | −$124,275.00 | 0.862 | 0/5 | $57,150.00 | 1170 |
| ES | US RTH 09:30–10:00 ET / 16:00 | +$38,072.50 | 1.051 | 3/5 | $28,170.00 | 1178 |
| GC | Gold fixed GMT+3 00:00–07:00 / 20:00 | +$216,760.00 | 1.248 | 4/5 | $51,727.50 | 1156 |
| GC | CME 18:00–01:00 ET / 14:00 | +$199,380.00 | 1.227 | 5/5 | $40,442.50 | 1152 |
| GC | US RTH 09:30–10:00 ET / 16:00 | −$106,280.00 | 0.855 | 1/5 | $76,427.50 | 1164 |

## Year-by-year baseline using ORIGINAL gold session

Original GMT+3 range **00:00–07:00**, stops **1%**, forced exit **20:00**, full futures contracts.

| Year | NQ net | NQ max DD | ES net | ES max DD | GC net | GC max DD |
|---|---:|---:|---:|---:|---:|---:|
| 2022 | −$56,975.00 | $79,937.50 | −$24,225.00 | $41,257.50 | −$35.00 | $22,802.50 |
| 2023 | +$34,025.00 | $16,177.50 | +$1,165.00 | $17,322.50 | +$2,730.00 | $19,377.50 |
| 2024 | +$63,735.00 | $31,432.50 | +$7,377.50 | $31,145.00 | +$49,245.00 | $14,627.50 |
| 2025 | +$21,930.00 | $41,582.50 | −$32,057.50 | $46,960.00 | +$33,170.00 | $51,727.50 |
| 2026 YTD through July | −$29,565.00 | $61,737.50 | −$25,045.00 | $39,352.50 | +$131,650.00 | $23,837.50 |

## US 09:30–10:00 ET range year-by-year (modified, not the same gold strategy)

| Year | NQ net | NQ max DD | ES net | ES max DD | GC net | GC max DD |
|---|---:|---:|---:|---:|---:|---:|
| 2022 | +$63,470.00 | $43,987.50 | +$19,165.00 | $28,170.00 | −$8,745.00 | $18,777.50 |
| 2023 | +$41,090.00 | $23,752.50 | −$2,647.50 | $26,987.50 | +$5,510.00 | $15,002.50 |
| 2024 | +$75,955.00 | $28,502.50 | +$11,455.00 | $17,212.50 | −$6,035.00 | $23,567.50 |
| 2025 | +$19,380.00 | $44,357.50 | −$2,735.00 | $26,122.50 | −$26,700.00 | $34,702.50 |
| 2026 YTD through July | −$22,870.00 | $72,177.50 | +$12,835.00 | $16,500.00 | −$70,310.00 | $76,427.50 |

## Comparison to previously tested XAUUSD spot gold

The previously published research uses **Dukascopy spot XAUUSD BID 15m** candles, a simulated **1 gold oz position**, fixed GMT+3 00:00–07:00/20:00, and **$0.30 total price spread per roundtrip**. This is **not COMEX GC** and its dollar P&L is **not comparable directly** to 1 GC futures contract of 100 oz. 2026 spot data also runs much later (through November 20), whereas the futures cross-market test ends July 31.

| Year | Original spot XAUUSD net / 1oz | Spot max annual DD |
|---|---:|---:|
| 2022 | +$75.11 | $185.65 |
| 2023 | +$31.51 | $173.30 |
| 2024 | +$399.63 | $131.01 |
| 2025 | +$470.72 | $551.94 |
| 2026 (through Nov 20) | +$2,336.29 | $238.55 |

## Findings and practical risks

1. The **15-minute candle timeframe** works technically on all three markets. But default 00:00–07:00 **GMT+3** occurs around the CME afternoon maintenance break (16:00/17:00 ET start depending DST), so it does not cleanly capture the CME overnight session.
2. **The gold schedule's economic logic does not transfer automatically to ES.** With realistic assumed futures tick costs, the original GMT+3 configuration was negative on ES across the five tested annual periods.
3. In this historical sample the 09:30–10:00 ET range was more promising on NQ and modestly positive on ES, but would be an **independently modified, shorter opening-range strategy**. It performed poorly on GC.
4. **Dollar P&L across one NQ, one ES and one GC is not an apples-to-apples risk comparison.** Multipliers, volatility, notional exposure and dollar stop distances differ; compare PF, drawdown, and ideally risk-normalized R statistics.
5. The Pine source's automated **visual MT5 bridge is hardcoded to `TVC:GOLD` and `XAUUSD`**. It cannot safely route NQ/ES or futures contracts unchanged. The backtest removed visuals, not the entry/exit order calculations. Rebuild instrument-aware routing and independently test broker symbol/expiry/size mapping before any live operation.
6. Results may differ on TradeStation/TradingView actual continuous futures, Databento prices, real broker spreads, realistic dynamic initial margin, roll-day exits, holiday sessions and tick-level fills. No out-of-sample or continuous-account equity proof is claimed.

## Reproduction

- [All 45 verified simulation rows as CSV](https://github.com/ChanakaWithanage/pine-backtest-studio/blob/main/research/gold-vs-nq-es-gc-2022-2026-full-results.csv)
- [Original Pine source](https://github.com/ChanakaWithanage/pine-backtest-studio/blob/main/research/gold-mt5-original-2026.pine)
- [Reusable futures source-data loader](https://github.com/ChanakaWithanage/pine-backtest-studio/blob/main/scripts/prepare-3futures-year.py)
- [PineTS annual runner](https://github.com/ChanakaWithanage/pine-backtest-studio/blob/main/scripts/compare-gold-nq-es-year.mjs)
- [Parallel 5-year GitHub Actions reproducible runs](https://github.com/ChanakaWithanage/pine-backtest-studio/actions/runs/47314061693)
- [Earlier spot gold 2010–2026 benchmark](https://github.com/ChanakaWithanage/pine-backtest-studio/blob/main/research/gold-2010-2026-original-vs-0711-10000.csv)

Only aggregate results were committed; we did not redistribute archived raw historical futures candles.
