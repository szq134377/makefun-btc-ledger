# BTC Ledger — Strategy

## Idea
Momentum trend-following, one asset at a time. Trade only on strong
EMA-crossover signals; fees (0.3% per fill) punish churn, and the score
(final BTC × (1 − worst drawdown)) punishes holding losers.

## Signals
- Per asset, EMA12 (fast) and EMA26 (slow) on the close price (pBTC).
- Warm-up: hold until at least 26 candles have been seen for that asset,
  so the slow EMA is trustworthy.
- Buy: fast EMA above slow EMA by more than 0.2% (`fast > slow × 1.002`).
  Buy 30% of available capital in that asset.
- Reversal exit: fast EMA below slow EMA by more than 0.2%
  (`fast < slow × 0.998`) while holding — sell 50% of the position.
- Hard stop: close price more than 5% below the entry price — sell 100%.

## Risk controls
- No position is opened on a weak/ambiguous cross (inside the ±0.2% band).
- A 5% hard stop caps the loss on any single trade.
- Exits are partial (50%) on reversal, so a whipsaw does not dump the
  whole position at once.

## Determinism
- No randomness, no wall-clock time, no network calls.
- Decisions depend only on the candle stream seen so far.
- Stdout carries decisions only; nothing else is printed.
