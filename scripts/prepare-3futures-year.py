#!/usr/bin/env python3
"""Prepare futures 15m research candles from public 1m CME archives.

Source: https://github.com/TamaraKGreen/nq-futures-stats-research
- NQ: research/data/nq_1min_2020_2026_{dev,oot}.parquet (raw front-month)
- ES, GC: research/data/raw_15y/{es,gc}_1min_YYYY.parquet (UTC).
- All three are continuous/front-month approximations with futures roll jumps.
- 2026 comparisons end July 31 inclusive, the earliest dataset cutoff.

Market data for internal research only; do not commit raw bars.
"""
from __future__ import annotations
import json
import sys
import os
import urllib.request
from pathlib import Path
import numpy as np
import pandas as pd

BASE="https://raw.githubusercontent.com/TamaraKGreen/nq-futures-stats-research/main/research/data"
OUT=Path("data/futures-research")
CACHE=OUT/"source"
OUT.mkdir(parents=True,exist_ok=True)
CACHE.mkdir(parents=True,exist_ok=True)
NY="America/New_York"
YEARS=[int(os.environ['FUTURES_RESEARCH_YEAR'])]
if YEARS[0] not in range(2022,2027): raise ValueError('Invalid requested year')
END2026=pd.Timestamp("2026-08-01T00:00:00Z")

def download(relative):
    target=CACHE / relative
    target.parent.mkdir(parents=True,exist_ok=True)
    if not target.exists() or target.stat().st_size<30_000:
        url=BASE+"/"+relative
        print("FETCHING",url,flush=True)
        request=urllib.request.Request(url,headers={"User-Agent":"research-only-futures-backtest/1.0"})
        with urllib.request.urlopen(request,timeout=180) as response, target.open("wb") as output:
            while True:
                block=response.read(1024*1024)
                if not block: break
                output.write(block)
    return target

def prep_nq():
    files=[download("nq_1min_2020_2026_dev.parquet"),download("nq_1min_2020_2026_oot.parquet")]
    pieces=[]
    for path in files:
        df=pd.read_parquet(path,columns=["ts","open","high","low","close","volume"])
        print("NQ source",path.name,df.shape,str(df.ts.iloc[0]),str(df.ts.iloc[-1]),flush=True)
        pieces.append(df)
    df=pd.concat(pieces,ignore_index=True)
    df["time"]=pd.to_datetime(df.ts,utc=True)
    return df[["time","open","high","low","close","volume"]]

def prep_raw(symbol):
    pieces=[]
    for year in YEARS:
        path=download(f"raw_15y/{symbol}_1min_{year}.parquet")
        raw=pd.read_parquet(path)
        expected={"Date","Time","Open","High","Low","Close","Volume"}
        if not expected.issubset(raw.columns):
            raise ValueError(f"{symbol} unexpected columns: {list(raw.columns)}")
        df=pd.DataFrame({
            "time":pd.to_datetime(raw["Date"]+" "+raw["Time"],utc=True),
            "open":pd.to_numeric(raw["Open"]),
            "high":pd.to_numeric(raw["High"]),
            "low":pd.to_numeric(raw["Low"]),
            "close":pd.to_numeric(raw["Close"]),
            "volume":pd.to_numeric(raw["Volume"])
        })
        print(symbol,"source",year,len(df),str(df.time.iloc[0]),str(df.time.iloc[-1]),flush=True)
        pieces.append(df)
    return pd.concat(pieces,ignore_index=True)

manifest={"source":"TamaraKGreen/nq-futures-stats-research",
          "sourceUrl":"https://github.com/TamaraKGreen/nq-futures-stats-research",
          "referencePeriod":"2022–2025 + 2026 until 2026-07-31 UTC",
          "notes":"Raw front-month futures NQ, ES and GC; roll gaps may affect PnL. NQ tz-aware ET converted UTC; ES/GC raw UTC.",
          "bySymbol":[]}
for symbol in ["nq","es","gc"]:
    df=prep_nq() if symbol=="nq" else prep_raw(symbol)
    df=df.drop_duplicates("time",keep="first").sort_values("time")
    df=df[(df.time>=pd.Timestamp("2022-01-01T00:00:00Z")) & (df.time<END2026)]
    if df.empty:raise ValueError(f"No {symbol} data")
    mask=(df.open>0) & (df.high>=df[["open","low","close"]].max(axis=1)) & (df.low<=df[["open","high","close"]].min(axis=1))
    if not mask.all():raise ValueError(f"{symbol} has {(~mask).sum()} invalid OHLC bars")
    annual=[]
    for year in YEARS:
        t0=pd.Timestamp(f"{year}-01-01T00:00:00Z")
        t1=min(pd.Timestamp(f"{year+1}-01-01T00:00:00Z"),END2026)
        sample=df[(df.time>=t0)&(df.time<t1)]
        if len(sample)<(150000 if year<2026 else 80000):
            raise ValueError(f"{symbol} {year} missing data; {len(sample)} one-minute bars")
        # UTC, 15-minute starts at :00/:15/:30/:45. Empty groups discarded.
        bars=sample.set_index("time").resample("15min").agg({
            "open":"first","high":"max","low":"min","close":"last","volume":"sum"
        }).dropna(subset=["open","high","low","close"])
        if len(bars)<(16000 if year<2026 else 9000):
            raise ValueError(f"{symbol} {year} incomplete 15m coverage: {len(bars)}")
        csv=bars.reset_index().assign(timestamp=lambda x:x.time.astype("int64")//1_000_000)
        dest=OUT/f"{symbol}-15m-{year}.csv"
        csv[["timestamp","open","high","low","close","volume"]].to_csv(dest,index=False,float_format="%.6f")
        row={"symbol":symbol,"year":year,"sourceOneMinuteBars":len(sample),
            "output15mBars":len(bars),"first":bars.index.min().isoformat(),
            "last":bars.index.max().isoformat(),"minPrice":float(bars.low.min()),
            "maxPrice":float(bars.high.max()),"max15mGapHours":float((bars.index.to_series().diff().dt.total_seconds()/3600).max()),
            "csvFile":str(dest)}
        print("FUTURES_YEAR "+json.dumps(row),flush=True)
        annual.append(row)
    manifest["bySymbol"].extend(annual)
(OUT/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
print("FUTURES_DATA_COMPLETE "+json.dumps({"symbols":["nq","es","gc"],"years":YEARS,"bars":sum(r["output15mBars"] for r in manifest["bySymbol"])}))
