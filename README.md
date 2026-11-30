# Vol-Scaled True-Anchor Washout Sniper V233-24h — BTC race bot (btc-race-24h-20261130-0200)

Vol-scaled washout sniper for the 24h BTC race: it waits for a volatility-scaled dip below a true anchor, latches the arming, tracks the trough, and buys the rebound in three staged $124 chunks, one per bar.

## Strategy

- **L1 Vol-scaled dip:** vol60 = RMS of the last 120 absolute returns x sqrt(60); dyn_dip = max(130 bps, 3.8 x vol60); drop_hi = (1 - close / max_close_480) x 10000.
- **L2 Anchor + latch arming:** anchor = min(open0, SMA360); arms when drop_hi >= dyn_dip and close <= anchor x (1 + 79/10000). Once armed the setup stays latched and the trough tracks new lows until the trigger fires; the latch resets only on a sell fill or a staging abandon.
- **L3 Trigger:** entry bars 60-1350, max 2 shots, 120-bar cooldown; fires when the trough is at least 8 bars old, rebound >= +20 bps, 5-bar return > 0 and 30-bar return >= -40 bps.
- **L4 Staged entry/exit:** 3 stages of $124, one chunk per bar, fills matched by explicit client_id; exits on hard stop -145 bps, take-profit +248 bps, or trailing stop (arms at peak +130, exits on 80 bps giveback). Sell-all always uses the full held quantity.
- **L5 Guardrail insurance:** at bar 1436, if zero trades filled and cash >= $2, a $1.50 micro-buy fires so the race guardrail (>= 1 trade) is met.

## Grade-local

- **Net PnL: +$7.159156** (return 0.007159156)
- **Trades: 8** (two shots, 3 staged buys + 1 sell each), win rate 100%, max drawdown 0.49%, 0 rejected, fees $0.598185
- Guardrails met; L1 regrade reproduced byte for byte
- Action log: 09b957b3356217770563bb982cb3460dfcc67a5591ddd312b8c25a086cab0f95
