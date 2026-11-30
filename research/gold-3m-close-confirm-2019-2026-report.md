# GOLD breakout — true 3-minute candle-close entry confirmation versus original wick breakout

## Conclusion

**3-minute candle-close confirmation reduced realized profit and increased the maximum drawdown in every one of the four tested periods** (2019, 2021, 2022 and 2026 YTD). It did not materially reduce trading frequency.

The reference is the exact supplied Gold Breakout 15M v1.1.0 order logic. Revised version v1.2.0 requires a completed 3-minute native candle to close strictly outside the original GMT+3 overnight range; only then does it submit a market order, filled next three-minute candle open.

**This comparison used original session hours 00:00–07:00 with 20:00 close.** It does not test 07:00–11:00 or 21:00 close; change those inputs and rerun if exploring that alternative.

## Data, controls and execution assumptions

- For 2019, 2021, 2022: public Dukascopy XAUUSD **BID 1-minute** OHLC archive via [Market-Data-Lab](https://github.com/kevingtlin/Market-Data-Lab/tree/main/xauusd/bid/m1).
- For 2026: same m1 archive to October 19 plus independently published actual Dukascopy BID ticks from October 19 through **November 22, 2026** (via [Touhid-HZ/xauusd-tick-data-2026](https://github.com/Touhid-HZ/xauusd-tick-data-2026)); weekly gzip tick CSVs were aggregated to minute, then 3m and 15m. This **does not cover November 23–30**.
- 15-minute and 3-minute OHLC were aggregated from the same underlying minute/tick observations. Repeated static quotes and non-trading weekend candles were removed.
- **Original 15m wick entry:** resting stop orders at the overnight range high/low; first touch fills, including wick-only touches.
- **3m wick control:** same stop-entry logic applied to real 3m candles. The control produced identical profits, drawdowns and trade counts to the 15m baseline for all four tested years.
- **3m close confirmation:** close of a completed 3m candle must be **strictly above range high or below range low**. Market entry is at the **next 3m candle open**, rather than at the wick/breakout price.
- The stop remains **1% of entry** (initially calculated from planned range-breakout level and re-set from actual fill), exit remains at **20:00 fixed GMT+3**; no take-profit and no prop-firm guard by default.
- Position size **1 unit**, tick **$0.01**, **15 ticks adverse slippage per fill** = $0.15 entry plus $0.15 exit = **$0.30 fixed total spread impact per completed trade**, commission zero.
- Main comparison starts each independent calendar year at **$10,000** solely to avoid the original script's 5% broker-simulator margin gate. Results are dollars per **one-unit position**, not dollar returns on a real $10,000 deposit.
- Additional tests with the exact script's original **$300** capital are in [all scenario CSV](https://github.com/ChanakaWithanage/pine-backtest-studio/blob/main/research/gold-3m-close-confirm-2019-2026-results.csv). Because high gold notional relative to $300 can prevent trades, the $300 results are less fair as a comparison of entry methods.

## Exact PineTS historical backtest results

| Year | 15m original net | 3m close net | Change from original | Original max DD | 3m close max DD | Trades original/3m |
|---|---:|---:|---:|---:|---:|---:|
| 2019 | −$196.37 | −$212.47 | −$16.10 | $249.37 | $276.90 | 253/252 |
| 2021 | +$235.14 | +$131.70 | −$103.44 | $148.61 | $187.13 | 255/255 |
| 2022 | +$75.11 | −$76.06 | −$151.17 | $185.65 | $227.16 | 255/255 |
| 2026 YTD | +$2292.38 | +$1685.47 | −$606.91 | $238.55 | $350.64 | 215/212 |

Sum of **separately reset annual** profits across these four periods: original **+$2406.26**, 3m-close confirmed **+$1528.64**; confirmation difference **−$877.62**. These are not returns on a continuous four-year compounded account.

## Why did confirmation not help?

The extra wait does filter wick-only touches, but most eligible trading days eventually also have a 3m closing breakout. Number of trades only fell from **978** to **974** across all four tested periods. Because entries are made at the next 3m open, later pricing can erase the benefit of avoiding early wick entries. These tests do **not** support replacing the original wick entry with mandatory 3m close confirmation.

The effect is much more pronounced when the original script is tested using default $300 capital in 2026: its 5% margin requirement and fixed one-unit size can stop it trading. Comparisons with $10,000 capital are used to isolate the entry method, not to recommend deposit size.

## Script, reports, reproducibility

- [Complete modified Pine v6 script](https://github.com/ChanakaWithanage/pine-backtest-studio/blob/main/samples/gold-breakout-3m-close-confirmed.pine)
- [All 20 scenario results: year, method, capital, net, drawdown, PF, trades](https://github.com/ChanakaWithanage/pine-backtest-studio/blob/main/research/gold-3m-close-confirm-2019-2026-results.csv)
- [Main four-year study GitHub Actions run](https://github.com/ChanakaWithanage/pine-backtest-studio/actions/runs/46364251002)
- [2026 supplementary tick-data extension + backtest](https://github.com/ChanakaWithanage/pine-backtest-studio/actions/runs/46364624288)
- [Comparison script](https://github.com/ChanakaWithanage/pine-backtest-studio/blob/main/scripts/test-gold-3m-close-2019-2026.mjs)
- [Minute archive / 3m + 15m aggregation](https://github.com/ChanakaWithanage/pine-backtest-studio/blob/main/scripts/fetch-gold-3m-research.mjs)
- [2026 tick-feed supplement script](https://github.com/ChanakaWithanage/pine-backtest-studio/blob/main/scripts/extend-gold-3m-2026-ticks.mjs)

Important: these are **backtest estimates**, not independently audited MT5 fills or the TVC:GOLD feed. A constant $0.30 total execution cost may not match broker spread variation. The Pine visual bridge immediately publishes the confirmed 3m entry intent after candle close (with fill still determined by MT5); verify the connected extension supports a 3m chart before live routing. No 3m close should be simulated from a 15m-only chart without actual lower-timeframe execution data.
