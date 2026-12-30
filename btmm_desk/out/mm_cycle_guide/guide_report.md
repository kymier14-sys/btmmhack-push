# Market maker cycle guide (15-minute bars): BTCUSD + NSDQ

Generated 2026-12-29 03:05 UTC. Guide only. No orders. Not financial advice.

## What this is

A guide tool, not a trading bot. It draws the market maker cycle template from the 2026-12-28 video study (ETM FX, Steel NQ, Traders Reality) and the Steve Mauro MMM PDF notes as a line schematic over the BTCUSD and NSDQ 15-minute chart. Every rule uses closed 15-minute bars only (no 5-minute bars). It reads the cycle in five phases:

1. **Accumulation** - Asia box 00:00-07:00 UTC (19:00-02:00 ET); needs a small range (<= 0.55 x ADR(14)).
2. **Manipulation** - London 07:00-12:30 UTC: wick outside the box and a close back inside (the raid) within 4 bars (15m bars, up to 60 min after the breach bar).
3. **Shift** - 15m body close beyond the opposite box edge before 12:30 UTC.
4. **Return (RTO)** - price comes back to the broken edge (the entry zone).
5. **Distribution** - NY best hours 13:00-16:00 UTC (8-11 AM ET): target 1 = 1x box measured move; target 2 = PDL/PDH or ADR(14) band; time stop 16:00 UTC.

At every step the guide shows the two stories: **what the crowd believes** (the perceived market) and **what the market maker likely intends**. A second panel projects the same template for the next session.

## Latest session read (E8 1m data resampled to closed 15m bars)

### BTCUSD (Bitcoin) - Mon 28 Dec (2026-12-28)

- Data to 22:15 UTC; last price 48,673.1.
- ADR(14) 2,377.9. Asia box 48,044.3 - 49,387.9 (mid 48,716.1), range 1,343.6 = 56% of ADR -> wide (caution: not a small Asian range).
- Prior day high/low: 50,371.2 / 48,857.1. Day open 49,218.4.
- First edge breach: below Asia low at 07:15 UTC.
- **State: BREAKOUT · NO TRAP** - Price accepted outside the box from 07:15 UTC.
- Crowd believes: Breakout traders finally get their move.
- MM intent: Trend delivery, not a reversal cycle. No raid happened.
- Guide: No reversal template. Do not fade the breakout. Re-check tomorrow.

### NSDQ (Nasdaq 100) - Mon 28 Dec (2026-12-28)

- Data to 22:15 UTC; last price 27,936.0.
- ADR(14) 729.3. Asia box 27,729.7 - 27,941.1 (mid 27,835.4), range 211.4 = 29% of ADR -> small (valid accumulation).
- Prior day high/low: 28,112.0 / 27,778.7. Day open 27,842.5.
- First edge breach: below Asia low at 07:15 UTC.
- **State: BREAKOUT · NO TRAP** - Price accepted outside the box from 07:15 UTC.
- Crowd believes: Breakout traders finally get their move.
- MM intent: Trend delivery, not a reversal cycle. No raid happened.
- Guide: No reversal template. Do not fade the breakout. Re-check tomorrow.

## Base rates in the 40-day cache

| Symbol | Valid sessions | Window | Raid days | Full cycle (raid+shift) | T1 hit | Stopped | Raid only | Trap failed | Breakout (no trap) | No raid | Small box share | Median box / ADR |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| BTCUSD | 40 | 2026-11-19 .. 2026-12-28 | 26 | 1 (1S / 0L) | 1 | 0 | 8 | 17 | 7 | 7 | 65% | 38% |
| NSDQ | 27 | 2026-11-19 .. 2026-12-28 | 16 | 1 (1S / 0L) | 0 | 1 | 2 | 13 | 3 | 8 | 70.4% | 34% |

The full raid -> shift cycle is rare: most sessions end as trap failed, raid only, breakout or no raid. That matches the 6-month study (`out/mm_model/report.md`): the strict London cycle almost never completed, and the mechanical sweep -> structure -> FVG/OB entries had no edge at desk costs. The guide is for reading context and avoiding forced trades, not a promise of profit.

## Next-session playbook (schematic projection)

These numbers use the last close and 14-day ADR; the real Asia box replaces the projected box after 07:00 UTC. They are scenario levels, not orders.

### BTCUSD -> next weekday session Tue 29 Dec (2026-12-29)

- Last close 48,673.1; ADR(14) 2,377.9; projected Asia box 48,138.1 - 49,208.2 (range 1,070.1 = 0.45 x ADR); PDF rails: PDL 47,620.6, PDH 49,387.9, ADR -1x 46,295.2, ADR +1x 51,051.0.
- **Bearish cycle:** sweep above 49,208.2 to about 49,529.2 (invalidation above 49,636.2) -> 15m close below 48,138.1 -> RTO at 48,138.1 -> T1 47,068.0, T2 46,295.2 (ADR band).
- **Bullish cycle:** sweep below 48,138.1 to about 47,817.1 (invalidation below 47,710.1) -> 15m close above 49,208.2 -> RTO at 49,208.2 -> T1 50,278.3, T2 51,051.0 (ADR band).
- Rule: no raid + close back inside, or no shift before 12:30 UTC = no cycle. Do not force it.

### NSDQ -> next weekday session Tue 29 Dec (2026-12-29)

- Last close 27,936.0; ADR(14) 729.3; projected Asia box 27,771.9 - 28,100.1 (range 328.2 = 0.45 x ADR); PDF rails: PDL 27,596.1, PDH 27,951.3, ADR -1x 27,206.7, ADR +1x 28,665.2.
- **Bearish cycle:** sweep above 28,100.1 to about 28,198.6 (invalidation above 28,231.4) -> 15m close below 27,771.9 -> RTO at 27,771.9 -> T1 27,443.7, T2 27,206.7 (ADR band).
- **Bullish cycle:** sweep below 27,771.9 to about 27,673.4 (invalidation below 27,640.6) -> 15m close above 28,100.1 -> RTO at 28,100.1 -> T1 28,428.3, T2 28,665.2 (ADR band).
- Rule: no raid + close back inside, or no shift before 12:30 UTC = no cycle. Do not force it.

## Files

- `btmm_desk/scripts/mm_cycle_guide.mjs` - data build, phase engine, page + report generator.
- `btmm_desk/scripts/mm_cycle_guide_page.html` - page template (HTML/CSS/JS canvas renderer).
- `btmm_desk/out/mm_cycle_guide/index.html` - self-contained guide page (open this).
- `btmm_desk/out/mm_cycle_guide/data.json` - computed days, phases, schematic inputs.
- `btmm_desk/out/mm_cycle_guide/guide_report.md` - this report.
- `btmm_desk/data/mm_guide_BTCUSD.json`, `mm_guide_NSDQ.json` - 40-day E8 1m cache.
- Prior study: `btmm_desk/out/mm_model/report.md`.

## Limits

- The videos give no stop, target distance, bar window or box threshold; the 4-bar raid, 23-bar Asia minimum (of 28), 0.55 x ADR small-box rule, 10% stop buffer and 1x box target are desk choices.
- The phase engine uses closed 15m bars only, resampled from E8 1m data (crypto 24/7; NSDQ has a daily break / holidays). Times are UTC; ET = UTC-5 in winter.
- The next-session box is an estimate from the last close and 0.45 x ADR, not a forecast. Replace it with the real box at 07:00 UTC.
- No orders, no bot, no phone server change. Not financial advice.
