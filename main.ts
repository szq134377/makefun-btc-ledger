// BTC Ledger — momentum bot (Node 22, stdlib only).
// Score = final BTC x (1 - worst drawdown), 0.3% fee per trade, 1 BTC paper.
// Strategy: EMA12/EMA26 crossover per asset (priced in BTC), 30% entries,
// 50% exits on reversal, 5% hard stop from entry. Trades only on strong
// signals: fees punish churn, and drawdown punishes holding losers.
//
// !!! PROTOCOL ASSUMED, NOT VERIFIED: the house kit (download needs the
// account API key) defines the real line protocol. This build assumes:
//   stdin : one JSON candle per line:
//           {"t":<unix>,"symbol":"ETH","o":..,"h":..,"l":..,"c":..,"v":..}
//           (close priced in BTC)
//   stdout: one decision per input line:
//           HOLD | BUY <SYMBOL> <PCT> | SELL <SYMBOL> <PCT>   (PCT >= 20)
// If the kit's protocol differs, only the readLine/emitDecision adapter at
// the bottom needs changing; the strategy core above it is unchanged.
import { createInterface } from "node:readline";

type Candle = { t: number; symbol: string; o: number; h: number; l: number; c: number; v: number };
type Pos = { qty: number; entry: number }; // qty in asset units, entry in BTC

const FAST = 12, SLOW = 26, STOP = 0.05;
const ema = new Map<string, { fast: number; slow: number; n: number }>();
const pos = new Map<string, Pos>();

function updateEma(sym: string, price: number): { fast: number; slow: number } {
  const s = ema.get(sym) ?? { fast: price, slow: price, n: 0 };
  const kf = 2 / (FAST + 1), ks = 2 / (SLOW + 1);
  s.fast = s.n === 0 ? price : price * kf + s.fast * (1 - kf);
  s.slow = s.n === 0 ? price : price * ks + s.slow * (1 - ks);
  s.n++;
  ema.set(sym, s);
  return s;
}

function decide(c: Candle): string {
  if (!(c.c > 0)) return "HOLD";
  const e = updateEma(c.symbol, c.c);
  if (e.n < SLOW) return "HOLD"; // warm-up: not enough candles to trust a cross
  const p = pos.get(c.symbol);
  const up = e.fast > e.slow * 1.002; // fast above slow by >0.2%: momentum up
  const down = e.fast < e.slow * 0.998;
  if (p) {
    if (c.c < p.entry * (1 - STOP)) { pos.delete(c.symbol); return `SELL ${c.symbol} 100`; }
    if (down) { pos.delete(c.symbol); return `SELL ${c.symbol} 50`; }
    return "HOLD";
  }
  if (up) { pos.set(c.symbol, { qty: 0, entry: c.c }); return `BUY ${c.symbol} 30`; }
  return "HOLD";
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const s = line.trim();
  if (!s) return;
  try {
    console.log(decide(JSON.parse(s) as Candle));
  } catch {
    console.log("HOLD");
  }
});
