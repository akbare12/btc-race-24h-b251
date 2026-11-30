import { runBars } from "./vendor/makefun-bars.ts";
/* Vol-Scaled True-Anchor Washout Sniper V233-24h — chunk $124/bar, k_vol 3.8, anchor -79, TP +248, SL 145, stages 3, trough 8, rebound +20, trailing +130/80, cooldown 120, window 60-1350, buy slippage 30 */
const MIC = 1000000n;
const CHUNK = 124n * MIC;
const MICRO = 1500000n;
const TP = 248n;
const SL = 145n;
const TRAIL_ARM = 130n;
const TRAIL_GIVE = 80n;
const KVOL = 3.8;
const OFFSET = -79;
const STAGES = 3;
const TROUGH_WAIT = 8;
const REBOUND_BPS = 20;
const COOLDOWN = 120;
const WIN_LO = 60;
const WIN_HI = 1350;
const INS_BAR = 1436;
const STAGE_TIMEOUT = 10;
const BUY_SLIP = 30;
const SELL_SLIP = 100;
const PS = 100000;
let SYM = "CBBTC";
let closes: number[] = [];
let open0: number | null = null;
let armed = false;
let trough = 0;
let troughBar = -1;
let triggerBar: number | null = null;
let sentStages = 0;
let filledStages = 0;
let stageAttempt = 0;
let pending: { stage: number; bar: number; attempt: number; id: string } | null = null;
let shotsUsed = 0;
let cooldownUntil = -1;
let peak = 0n;
let prevHolding = false;
let exitSent = false;
let exitId = "";
let filledTrades = 0;
let microSent = false;
function sma(n: number): number { const m = Math.min(n, closes.length); if (m === 0) return 0; let s = 0; for (let k = closes.length - m; k < closes.length; k++) s += closes[k]; return s / m; }
function maxClose(n: number): number { const m = Math.min(n, closes.length); let mx = 0; for (let k = closes.length - m; k < closes.length; k++) if (closes[k] > mx) mx = closes[k]; return mx; }
function retBps(n: number): number { const len = closes.length; if (len <= n) return 0; const c0 = closes[len - 1 - n]; if (c0 <= 0) return 0; return ((closes[len - 1] - c0) / c0) * 10000; }
function volBps(): number { const len = closes.length; if (len < 121) return 0; let ss = 0; for (let k = len - 120; k < len; k++) { const r = (closes[k] - closes[k - 1]) / closes[k - 1]; ss += r * r; } return Math.sqrt(ss / 120) * Math.sqrt(60) * 10000; }
function buyOrder(notional: bigint, id: string): any { return { side: "buy", symbol: SYM, notional_quote_units: notional, max_slippage_bps: BUY_SLIP, client_id: id }; }
function onHello(state: any): void { const s0 = state.hello.symbols && state.hello.symbols[0]; if (s0 && s0.symbol) SYM = s0.symbol; }
function onBatch(state: any, batch: any): any[] {
  const bars = batch.bars || [];
  let bar: any = null;
  for (const b of bars) if (b.symbol === SYM) bar = b;
  if (bar === null && bars.length > 0) bar = bars[bars.length - 1];
  if (bar === null) return [];
  const c = Number(BigInt(bar.c)) / PS;
  closes.push(c);
  if (open0 === null) open0 = Number(BigInt(bar.o)) / PS;
  const i = state.seq - state.warmupBars;
  for (const f of batch.fills || []) {
    if (f.status === "filled") {
      filledTrades++;
      if (typeof f.client_id === "string" && f.client_id.charAt(0) === "c" && pending !== null && f.client_id === pending.id) { filledStages++; pending = null; }
      if (typeof f.client_id === "string" && f.client_id.charAt(0) === "x" && f.client_id === exitId) { exitSent = false; exitId = ""; peak = 0n; cooldownUntil = i + COOLDOWN; }
    } else if (f.status === "rejected") {
      if (typeof f.client_id === "string" && pending !== null && f.client_id === pending.id) pending = null;
      if (typeof f.client_id === "string" && f.client_id === exitId) { exitSent = false; exitId = ""; }
    }
  }
  if (state.warmingUp) return [];
  const held = state.positions.get(SYM);
  const val: bigint = held != null ? state.value(SYM, held.qty) : 0n;
  const holding: boolean = held != null && val >= MIC;
  let gain = 0n;
  if (holding && held.cost > 0n) gain = ((val - held.cost) * 10000n) / held.cost;
  if (holding) { if (!prevHolding) peak = 0n; if (gain > peak) peak = gain; }
  prevHolding = holding;
  if (holding && !exitSent) {
    if (gain <= -SL || gain >= TP || (peak >= TRAIL_ARM && peak - gain >= TRAIL_GIVE)) {
      exitId = "x" + i; exitSent = true;
      return [{ side: "sell", symbol: SYM, qty: held.qty, max_slippage_bps: SELL_SLIP, client_id: exitId }];
    }
  }
  if (holding && exitSent) return [];
  if (triggerBar !== null) {
    if (pending !== null) return [];
    if (filledStages >= STAGES) { triggerBar = null; sentStages = 0; filledStages = 0; stageAttempt = 0; }
    else if (sentStages > filledStages) {
      if ((filledStages === 0 && i - triggerBar > STAGE_TIMEOUT) || i - triggerBar > 30) { triggerBar = null; sentStages = 0; filledStages = 0; stageAttempt = 0; pending = null; armed = false; trough = 0; troughBar = -1; return []; }
      if (state.cash < CHUNK) return [];
      const stage = filledStages + 1;
      const id = "c" + triggerBar + "s" + stage + "a" + stageAttempt; stageAttempt++;
      sentStages = stage; pending = { stage, bar: i, attempt: stageAttempt, id };
      return [buyOrder(CHUNK, id)];
    } else {
      if (state.cash < CHUNK) return [];
      const stage = filledStages + 1;
      const id = "c" + triggerBar + "s" + stage + "a0"; stageAttempt = 1;
      sentStages = stage; pending = { stage, bar: i, attempt: 0, id };
      return [buyOrder(CHUNK, id)];
    }
  }
  if (i >= WIN_LO && i <= WIN_HI && closes.length >= 121 && open0 !== null) {
    const maxC = maxClose(480);
    const dropHi = maxC > 0 ? (1 - c / maxC) * 10000 : 0;
    const dynDip = Math.max(130, KVOL * volBps());
    const anchor = Math.min(open0, sma(360));
    const thresh = anchor * (1 - OFFSET / 10000);
    if (!armed && dropHi >= dynDip && c <= thresh) { armed = true; trough = c; troughBar = i; }
    if (armed && c < trough) { trough = c; troughBar = i; }
    if (armed && !holding && triggerBar === null && shotsUsed < 2 && i >= cooldownUntil && troughBar >= 0 && i - troughBar >= TROUGH_WAIT) {
      const rebound = trough > 0 ? ((c - trough) / trough) * 10000 : 0;
      if (rebound >= REBOUND_BPS && retBps(5) > 0 && retBps(30) >= -40 && state.cash >= CHUNK) {
        shotsUsed++;
        triggerBar = i; sentStages = 0; filledStages = 0; stageAttempt = 1;
        const id = "c" + i + "s1a0";
        sentStages = 1; pending = { stage: 1, bar: i, attempt: 0, id };
        return [buyOrder(CHUNK, id)];
      }
    }
  }
  if (i === INS_BAR && filledTrades === 0 && !microSent && !holding && triggerBar === null && state.cash >= 2n * MIC) {
    microSent = true;
    return [buyOrder(MICRO, "m1436")];
  }
  return [];
}
await runBars({ onHello, onBatch });

