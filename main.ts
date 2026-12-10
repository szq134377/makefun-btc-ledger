// BTC Ledger — momentum bot (Node 22, stdlib only).
// Protocol verified 2026-12-10 against the house kit (btc-ledger/v1,
// protocol.schema.json): stdin is newline-delimited JSON, one candle per
// line: {"asset":"ETH","t":<close ms>,"open":"<pBTC>","high":"<pBTC>",
// "low":"<pBTC>","close":"<pBTC>","volume":"0"} — prices are integer
// decimal strings in pBTC (10^-12 BTC) per whole unit. Stdout answers each
// line with exactly one JSON object before the next line is sent:
// {"action":"hold"} | {"action":"buy","pct":N} | {"action":"sell","pct":N},
// N a whole number 20..100. Anything else counts as a hold. Fills happen at
// the asset's next candle open with a 0.3% fee; an order on the last step
// never fills. Score = final BTC x (1 - worst drawdown); an entry with no
// filled trade ranks below every entry that traded and takes no prize.
//
// Strategy: EMA12/EMA26 crossover per asset on the close price (in pBTC),
// 30% entries, 50% exits on reversal, 100% exit on a 5% hard stop from
// entry. Trades only on strong signals: fees punish churn, and drawdown
// punishes holding losers. Deterministic: no randomness, no time, no
// network. Nothing but decisions is written to stdout.
import { createInterface } from "node:readline";

type Candle = { asset: string; t: number; open: string; high: string; low: string; close: string; volume: string };

const FAST = 12, SLOW = 26, STOP = 0.05;
const ema = new Map<string, { fast: number; slow: number; n: number }>();
const pos = new Map<string, number>(); // asset -> entry close price (pBTC)

function updateEma(sym: string, price: number): { fast: number; slow: number; n: number } {
  const s = ema.get(sym) ?? { fast: price, slow: price, n: 0 };
  const kf = 2 / (FAST + 1), ks = 2 / (SLOW + 1);
  s.fast = s.n === 0 ? price : price * kf + s.fast * (1 - kf);
  s.slow = s.n === 0 ? price : price * ks + s.slow * (1 - ks);
  s.n++;
  ema.set(sym, s);
  return s;
}

function decide(c: Candle): string {
  const price = Number(c.close);
  if (!Number.isFinite(price) || price <= 0) return '{"action":"hold"}';
  const e = updateEma(c.asset, price);
  if (e.n < SLOW) return '{"action":"hold"}'; // warm-up: not enough candles to trust a cross
  const entry = pos.get(c.asset);
  const up = e.fast > e.slow * 1.002; // fast above slow by >0.2%: momentum up
  const down = e.fast < e.slow * 0.998;
  if (entry !== undefined) {
    if (price < entry * (1 - STOP)) { pos.delete(c.asset); return '{"action":"sell","pct":100}'; }
    if (down) { pos.delete(c.asset); return '{"action":"sell","pct":50}'; }
    return '{"action":"hold"}';
  }
  if (up) { pos.set(c.asset, price); return '{"action":"buy","pct":30}'; }
  return '{"action":"hold"}';
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const s = line.trim();
  if (!s) return;
  try {
    console.log(decide(JSON.parse(s) as Candle));
  } catch {
    console.log('{"action":"hold"}');
  }
});
