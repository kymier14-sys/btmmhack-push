# Old D-candle results vs clean rolled-up daily candles (2026-12-22)

Same window (2026-08-23 .. 2026-12-22), same rules, 2-pip cost, stop first. Old = E8 `resolution D` candles (incomplete on many dates); clean = UTC days rolled up from 15m candles (15m 180-day pull, stub Sundays dropped, running day kept). Old reports: `out/legacy_dbias/`. Comparison tables: part 1 in `compare_part1.md`.

## Weekly high/low (backtest_lwhl.py)
| Row | Old D-candle | Clean rolled-up days |
|---|---|---|
| M1_touch_fade_TP50 | n=154 wr=20.8 avg=-10.24 pf=0.51 | n=151 wr=19.9 avg=-10.88 pf=0.48 |
| M1_touch_fade_TP100 | n=154 wr=11.0 avg=-9.04 pf=0.59 | n=151 wr=10.6 avg=-9.52 pf=0.57 |
| M2_alert_rule_TP50 | n=1176 wr=15.1 avg=-15.17 pf=0.33 | n=1166 wr=15.4 avg=-14.89 pf=0.34 |
| M2_alert_rule_TP100 | n=1176 wr=9.6 avg=-13.56 pf=0.43 | n=1166 wr=9.6 avg=-13.51 pf=0.43 |
| M3_wick_reject_TP50 | n=143 wr=31.5 avg=-2.08 pf=0.88 | n=142 wr=28.2 avg=-4.34 pf=0.77 |
| M3_wick_reject_TP100 | n=143 wr=19.6 avg=1.9 pf=1.1 | n=142 wr=15.5 avg=-3.21 pf=0.85 |
| M4_reject_session_3dc_TP50 | n=70 wr=31.4 avg=-2.13 pf=0.88 | n=72 wr=33.3 avg=-0.24 pf=0.99 |
| M4_reject_session_3dc_TP100 | n=70 wr=21.4 avg=4.14 pf=1.21 | n=72 wr=19.4 avg=3.0 pf=1.16 |
| M5_touch_breakout_TP50 | n=154 wr=20.8 avg=-9.9 pf=0.52 | n=151 wr=19.2 avg=-11.13 pf=0.47 |
| M5_touch_breakout_TP100 | n=154 wr=10.4 avg=-9.72 pf=0.56 | n=151 wr=8.6 avg=-12.1 pf=0.47 |

## MMM segments default SL27 TP50/100 (backtest_mmm.py)
| Row | Old D-candle | Clean rolled-up days |
|---|---|---|
| A1_asia_zone_fade_TP50 | n=72 wr=20.8 avg=2.44 pf=1.2 | n=72 wr=20.8 avg=2.44 pf=1.2 |
| A1_asia_zone_fade_TP100 | n=72 wr=1.4 avg=2.75 pf=1.23 | n=72 wr=1.4 avg=2.75 pf=1.23 |
| A2_asia_zone_reject_TP50 | n=212 wr=13.7 avg=-1.52 pf=0.88 | n=215 wr=13.5 avg=-1.58 pf=0.88 |
| A2_asia_zone_reject_TP100 | n=212 wr=3.3 avg=-1.4 pf=0.89 | n=215 wr=3.3 avg=-1.46 pf=0.89 |
| B1_prev_day_touch_fade_TP50 | n=971 wr=15.7 avg=-10.11 pf=0.48 | n=725 wr=16.6 avg=-8.99 pf=0.53 |
| B1_prev_day_touch_fade_TP100 | n=971 wr=8.2 avg=-8.23 pf=0.59 | n=725 wr=9.2 avg=-6.9 pf=0.65 |
| B2_prev_day_reject_TP50 | n=786 wr=23.0 avg=-3.34 pf=0.8 | n=596 wr=21.1 avg=-4.41 pf=0.74 |
| B2_prev_day_reject_TP100 | n=786 wr=11.8 avg=-1.9 pf=0.9 | n=596 wr=12.8 avg=-0.99 pf=0.94 |
| C1_adr_fade_TP50 | n=500 wr=22.2 avg=-3.32 pf=0.81 | n=223 wr=19.3 avg=-5.15 pf=0.7 |
| C1_adr_fade_TP100 | n=500 wr=9.4 avg=-1.72 pf=0.91 | n=223 wr=11.2 avg=-2.88 pf=0.84 |
| C2_3x_adr_fade_TP50 | n=29 wr=31.0 avg=0.8 pf=1.05 | n=7 wr=28.6 avg=-5.0 pf=0.74 |
| C2_3x_adr_fade_TP100 | n=29 wr=20.7 avg=7.02 pf=1.42 | n=7 wr=14.3 avg=-8.86 pf=0.62 |
| C3_adr_rejection_TP50 | n=469 wr=29.9 avg=4.11 pf=1.29 | n=195 wr=14.4 avg=-8.39 pf=0.52 |
| C3_adr_rejection_TP100 | n=469 wr=14.3 avg=7.34 pf=1.48 | n=195 wr=8.2 avg=-6.5 pf=0.64 |
| D_nyc_reversal_TP50 | n=370 wr=17.8 avg=-4.58 pf=0.72 | n=158 wr=15.2 avg=-5.26 pf=0.67 |
| D_nyc_reversal_TP100 | n=370 wr=9.2 avg=-4.03 pf=0.77 | n=158 wr=11.4 avg=-1.21 pf=0.93 |
| E1_ema_cross_trend_TP50 | n=1051 wr=27.1 avg=-3.58 pf=0.8 | n=1054 wr=27.2 avg=-3.6 pf=0.8 |
| E1_ema_cross_trend_TP100 | n=1032 wr=16.2 avg=-1.3 pf=0.94 | n=1035 wr=16.2 avg=-1.34 pf=0.93 |
| E2_ema200_bounce_TP50 | n=1163 wr=25.7 avg=-5.47 pf=0.71 | n=1174 wr=25.7 avg=-5.43 pf=0.71 |
| E2_ema200_bounce_TP100 | n=1123 wr=15.9 avg=-3.29 pf=0.84 | n=1132 wr=15.9 avg=-3.24 pf=0.85 |
| F_rsi_sharkfin_TP50 | n=1165 wr=25.8 avg=-5.46 pf=0.71 | n=1178 wr=25.6 avg=-5.51 pf=0.71 |
| F_rsi_sharkfin_TP100 | n=1117 wr=14.9 avg=-3.61 pf=0.83 | n=1129 wr=14.8 avg=-3.63 pf=0.83 |

## MMM segments SL40 TP100/150
| Row | Old D-candle | Clean rolled-up days |
|---|---|---|
| A1_asia_zone_fade_TP100 | n=None wr=None avg=None pf=None | n=72 wr=1.4 avg=2.47 pf=1.18 |
| A1_asia_zone_fade_TP150 | n=None wr=None avg=None pf=None | n=72 wr=0.0 avg=2.43 pf=1.18 |
| A2_asia_zone_reject_TP100 | n=None wr=None avg=None pf=None | n=215 wr=3.3 avg=0.8 pf=1.06 |
| A2_asia_zone_reject_TP150 | n=None wr=None avg=None pf=None | n=215 wr=0.9 avg=0.96 pf=1.07 |
| B1_prev_day_touch_fade_TP100 | n=None wr=None avg=None pf=None | n=725 wr=12.0 avg=-10.07 pf=0.62 |
| B1_prev_day_touch_fade_TP150 | n=None wr=None avg=None pf=None | n=725 wr=7.3 avg=-10.69 pf=0.61 |
| B2_prev_day_reject_TP100 | n=None wr=None avg=None pf=None | n=596 wr=16.8 avg=-1.63 pf=0.93 |
| B2_prev_day_reject_TP150 | n=None wr=None avg=None pf=None | n=596 wr=10.4 avg=-2.81 pf=0.89 |
| C1_adr_fade_TP100 | n=None wr=None avg=None pf=None | n=223 wr=14.8 avg=-5.29 pf=0.78 |
| C1_adr_fade_TP150 | n=None wr=None avg=None pf=None | n=223 wr=9.9 avg=-4.39 pf=0.82 |
| C2_3x_adr_fade_TP100 | n=None wr=None avg=None pf=None | n=7 wr=14.3 avg=-20.0 pf=0.42 |
| C2_3x_adr_fade_TP150 | n=None wr=None avg=None pf=None | n=7 wr=14.3 avg=-12.86 pf=0.62 |
| C3_adr_rejection_TP100 | n=None wr=None avg=None pf=None | n=195 wr=12.8 avg=-6.23 pf=0.73 |
| C3_adr_rejection_TP150 | n=None wr=None avg=None pf=None | n=195 wr=9.7 avg=-2.94 pf=0.88 |
| D_nyc_reversal_TP100 | n=None wr=None avg=None pf=None | n=158 wr=13.3 avg=-5.19 pf=0.77 |
| D_nyc_reversal_TP150 | n=None wr=None avg=None pf=None | n=158 wr=10.1 avg=-2.87 pf=0.88 |
| E1_ema_cross_trend_TP100 | n=None wr=None avg=None pf=None | n=1000 wr=21.3 avg=-3.17 pf=0.88 |
| E1_ema_cross_trend_TP150 | n=None wr=None avg=None pf=None | n=994 wr=16.2 avg=-0.74 pf=0.97 |
| E2_ema200_bounce_TP100 | n=None wr=None avg=None pf=None | n=1048 wr=21.7 avg=-4.08 pf=0.85 |
| E2_ema200_bounce_TP150 | n=None wr=None avg=None pf=None | n=1024 wr=16.3 avg=-1.53 pf=0.95 |
| F_rsi_sharkfin_TP100 | n=None wr=None avg=None pf=None | n=1085 wr=19.4 avg=-6.34 pf=0.77 |
| F_rsi_sharkfin_TP150 | n=None wr=None avg=None pf=None | n=1063 wr=13.8 avg=-4.51 pf=0.85 |

## ADR focus C3 default SL27 TP50/100 (focus_adr.py)
| Variant | Old | Clean |
|---|---|---|
| V0_all_TP50 | n=469 wr=29.9 avg=4.11 pf=1.29 | n=195 wr=14.4 avg=-8.39 pf=0.52 |
| V0_all_TP100 | n=469 wr=14.3 avg=7.34 pf=1.48 | n=195 wr=8.2 avg=-6.5 pf=0.64 |
| V1_london_ny_TP50 | n=327 wr=27.2 avg=2.94 pf=1.21 | n=167 wr=12.6 avg=-9.57 pf=0.47 |
| V1_london_ny_TP100 | n=327 wr=14.1 avg=5.97 pf=1.38 | n=167 wr=7.8 avg=-7.35 pf=0.6 |
| V2_core_pairs_TP50 | n=391 wr=33.5 avg=8.48 pf=1.7 | n=152 wr=15.1 avg=-5.65 pf=0.64 |
| V2_core_pairs_TP100 | n=391 wr=15.1 avg=11.53 pf=1.85 | n=152 wr=7.9 avg=-4.04 pf=0.75 |
| V3_core_session_TP50 | n=288 wr=29.9 avg=6.19 pf=1.48 | n=136 wr=13.2 avg=-7.3 pf=0.56 |
| V3_core_session_TP100 | n=288 wr=14.9 avg=9.11 pf=1.64 | n=136 wr=7.4 avg=-5.68 pf=0.67 |
| V4_ema200_align_TP50 | n=160 wr=35.6 avg=10.86 pf=1.92 | n=3 wr=66.7 avg=24.33 pf=3.7 |
| V4_ema200_align_TP100 | n=160 wr=17.5 avg=15.95 pf=2.25 | n=3 wr=33.3 avg=39.97 pf=5.44 |
| V5_3dc_not_day2_TP50 | n=367 wr=30.8 avg=5.36 pf=1.4 | n=153 wr=13.7 avg=-8.72 pf=0.51 |
| V5_3dc_not_day2_TP100 | n=367 wr=14.2 avg=9.11 pf=1.63 | n=153 wr=7.8 avg=-7.34 pf=0.61 |
| V0_all_TP50_cap3 | n=249 wr=31.7 avg=4.69 pf=1.34 | n=154 wr=14.3 avg=-8.81 pf=0.51 |
| V0_all_TP100_cap3 | n=249 wr=13.3 avg=5.89 pf=1.38 | n=154 wr=8.4 avg=-7.16 pf=0.62 |
| V1_london_ny_TP50_cap3 | n=209 wr=30.6 avg=6.18 pf=1.48 | n=137 wr=10.9 avg=-10.75 pf=0.42 |
| V1_london_ny_TP100_cap3 | n=209 wr=15.3 avg=8.09 pf=1.55 | n=137 wr=7.3 avg=-8.87 pf=0.54 |
| V2_core_pairs_TP50_cap3 | n=234 wr=36.8 avg=11.25 pf=2.02 | n=132 wr=13.6 avg=-7.61 pf=0.55 |
| V2_core_pairs_TP100_cap3 | n=234 wr=14.1 avg=12.12 pf=1.93 | n=132 wr=7.6 avg=-6.23 pf=0.65 |
| V3_core_session_TP50_cap3 | n=197 wr=32.0 avg=8.89 pf=1.76 | n=123 wr=10.6 avg=-9.8 pf=0.45 |
| V3_core_session_TP100_cap3 | n=197 wr=15.7 avg=10.66 pf=1.79 | n=123 wr=6.5 avg=-8.52 pf=0.54 |
| breakdown | n=None wr=None avg=None pf=None | n=None wr=None avg=None pf=None |

## ADR focus C3 SL40 TP100/150
| Variant | Old | Clean |
|---|---|---|
| V0_all_TP100 | n=None wr=None avg=None pf=None | n=195 wr=12.8 avg=-6.23 pf=0.73 |
| V0_all_TP150 | n=None wr=None avg=None pf=None | n=195 wr=9.7 avg=-2.94 pf=0.88 |
| V1_london_ny_TP100 | n=None wr=None avg=None pf=None | n=167 wr=12.0 avg=-7.47 pf=0.69 |
| V1_london_ny_TP150 | n=None wr=None avg=None pf=None | n=167 wr=9.0 avg=-3.99 pf=0.83 |
| V2_core_pairs_TP100 | n=None wr=None avg=None pf=None | n=152 wr=12.5 avg=-2.21 pf=0.89 |
| V2_core_pairs_TP150 | n=None wr=None avg=None pf=None | n=152 wr=9.2 avg=1.29 pf=1.06 |
| V3_core_session_TP100 | n=None wr=None avg=None pf=None | n=136 wr=11.0 avg=-5.21 pf=0.76 |
| V3_core_session_TP150 | n=None wr=None avg=None pf=None | n=136 wr=8.1 avg=-1.37 pf=0.94 |
| V4_ema200_align_TP100 | n=None wr=None avg=None pf=None | n=3 wr=66.7 avg=82.3 pf=999.0 |
| V4_ema200_align_TP150 | n=None wr=None avg=None pf=None | n=3 wr=66.7 avg=115.63 pf=999.0 |
| V5_3dc_not_day2_TP100 | n=None wr=None avg=None pf=None | n=153 wr=11.8 avg=-7.71 pf=0.68 |
| V5_3dc_not_day2_TP150 | n=None wr=None avg=None pf=None | n=153 wr=8.5 avg=-5.35 pf=0.78 |
| V0_all_TP100_cap3 | n=None wr=None avg=None pf=None | n=154 wr=14.3 avg=-4.88 pf=0.79 |
| V0_all_TP150_cap3 | n=None wr=None avg=None pf=None | n=154 wr=11.0 avg=-1.56 pf=0.94 |
| V1_london_ny_TP100_cap3 | n=None wr=None avg=None pf=None | n=137 wr=12.4 avg=-7.4 pf=0.69 |
| V1_london_ny_TP150_cap3 | n=None wr=None avg=None pf=None | n=137 wr=9.5 avg=-4.11 pf=0.83 |
| V2_core_pairs_TP100_cap3 | n=None wr=None avg=None pf=None | n=132 wr=12.9 avg=-3.62 pf=0.83 |
| V2_core_pairs_TP150_cap3 | n=None wr=None avg=None pf=None | n=132 wr=9.8 avg=-0.2 pf=0.99 |
| V3_core_session_TP100_cap3 | n=None wr=None avg=None pf=None | n=123 wr=10.6 avg=-7.79 pf=0.67 |
| V3_core_session_TP150_cap3 | n=None wr=None avg=None pf=None | n=123 wr=8.1 avg=-4.2 pf=0.82 |
| breakdown | n=None wr=None avg=None pf=None | n=None wr=None avg=None pf=None |

## PDF patterns default SL27 TP50/100
| Row | Old | Clean |
|---|---|---|
| P1_pin_stophunt_TP50 | n=691 wr=21.4 avg=-4.22 pf=0.75 | n=697 wr=21.4 avg=-4.21 pf=0.75 |
| P1_pin_stophunt_TP100 | n=691 wr=12.6 avg=-2.35 pf=0.87 | n=697 wr=12.5 avg=-2.41 pf=0.87 |
| P2_mw_2nd_leg_TP50 | n=8 wr=0.0 avg=-16.19 pf=0.2 | n=8 wr=0.0 avg=-16.19 pf=0.2 |
| P2_mw_2nd_leg_TP100 | n=8 wr=0.0 avg=-16.19 pf=0.2 | n=8 wr=0.0 avg=-16.19 pf=0.2 |
| P3_33_trade_TP50 | n=36 wr=19.4 avg=-10.62 pf=0.48 | n=39 wr=15.4 avg=-15.15 pf=0.34 |
| P3_33_trade_TP100 | n=36 wr=11.1 avg=-11.49 pf=0.49 | n=39 wr=7.7 avg=-16.66 pf=0.32 |
| P4_straightaway_TP50 | n=608 wr=23.8 avg=-2.46 pf=0.85 | n=612 wr=23.9 avg=-2.46 pf=0.85 |
| P4_straightaway_TP100 | n=608 wr=13.7 avg=0.2 pf=1.01 | n=612 wr=13.7 avg=0.26 pf=1.01 |
| P5_ema200_mw_TP50 | n=1163 wr=25.7 avg=-5.47 pf=0.71 | n=1174 wr=25.7 avg=-5.43 pf=0.71 |
| P5_ema200_mw_TP100 | n=1123 wr=15.9 avg=-3.29 pf=0.84 | n=1132 wr=15.9 avg=-3.24 pf=0.85 |
| P6_cross_5_13_TP50 | n=1051 wr=27.1 avg=-3.58 pf=0.8 | n=1054 wr=27.2 avg=-3.6 pf=0.8 |
| P6_cross_5_13_TP100 | n=1032 wr=16.2 avg=-1.3 pf=0.94 | n=1035 wr=16.2 avg=-1.34 pf=0.93 |
| P7_shark_fin_TP50 | n=1165 wr=25.8 avg=-5.46 pf=0.71 | n=1178 wr=25.6 avg=-5.51 pf=0.71 |
| P7_shark_fin_TP100 | n=1117 wr=14.9 avg=-3.61 pf=0.83 | n=1129 wr=14.8 avg=-3.63 pf=0.83 |
| P8_nyc_reversal_TP50 | n=370 wr=17.8 avg=-4.58 pf=0.72 | n=158 wr=15.2 avg=-5.26 pf=0.67 |
| P8_nyc_reversal_TP100 | n=370 wr=9.2 avg=-4.03 pf=0.77 | n=158 wr=11.4 avg=-1.21 pf=0.93 |

## PDF patterns SL40 TP100/150
| Row | Old | Clean |
|---|---|---|
| P1_pin_stophunt_TP100 | n=691 wr=16.8 avg=-2.12 pf=0.91 | n=697 wr=16.6 avg=-2.22 pf=0.9 |
| P1_pin_stophunt_TP150 | n=691 wr=11.0 avg=-2.79 pf=0.89 | n=697 wr=10.9 avg=-2.88 pf=0.88 |
| P2_mw_2nd_leg_TP100 | n=8 wr=0.0 avg=-16.38 pf=0.3 | n=8 wr=0.0 avg=-16.38 pf=0.3 |
| P2_mw_2nd_leg_TP150 | n=8 wr=0.0 avg=-16.38 pf=0.3 | n=8 wr=0.0 avg=-16.38 pf=0.3 |
| P3_33_trade_TP100 | n=36 wr=11.1 avg=-19.93 pf=0.36 | n=39 wr=7.7 avg=-27.77 pf=0.22 |
| P3_33_trade_TP150 | n=36 wr=8.3 avg=-19.65 pf=0.39 | n=39 wr=5.1 avg=-28.8 pf=0.21 |
| P4_straightaway_TP100 | n=608 wr=18.1 avg=0.33 pf=1.01 | n=612 wr=18.1 avg=0.35 pf=1.02 |
| P4_straightaway_TP150 | n=608 wr=11.8 avg=0.07 pf=1.0 | n=612 wr=11.9 avg=0.17 pf=1.01 |
| P5_ema200_mw_TP100 | n=1040 wr=21.5 avg=-4.24 pf=0.85 | n=1048 wr=21.7 avg=-4.08 pf=0.85 |
| P5_ema200_mw_TP150 | n=1016 wr=16.3 avg=-1.72 pf=0.94 | n=1024 wr=16.3 avg=-1.53 pf=0.95 |
| P6_cross_5_13_TP100 | n=997 wr=21.3 avg=-3.09 pf=0.89 | n=1000 wr=21.3 avg=-3.17 pf=0.88 |
| P6_cross_5_13_TP150 | n=992 wr=16.1 avg=-0.57 pf=0.98 | n=994 wr=16.2 avg=-0.74 pf=0.97 |
| P7_shark_fin_TP100 | n=1073 wr=19.5 avg=-6.27 pf=0.78 | n=1085 wr=19.4 avg=-6.34 pf=0.77 |
| P7_shark_fin_TP150 | n=1051 wr=14.0 avg=-4.4 pf=0.85 | n=1063 wr=13.8 avg=-4.51 pf=0.85 |
| P8_nyc_reversal_TP100 | n=370 wr=12.4 avg=-4.92 pf=0.78 | n=158 wr=13.3 avg=-5.19 pf=0.77 |
| P8_nyc_reversal_TP150 | n=370 wr=9.7 avg=-2.26 pf=0.9 | n=158 wr=10.1 avg=-2.87 pf=0.88 |

## ICT Judas default SL27 TP50/100
| Row | Old | Clean |
|---|---|---|
| J1_ict_judas_london_TP50 | n=238 wr=21.0 avg=-5.55 pf=0.69 | n=240 wr=21.2 avg=-5.41 pf=0.69 |
| J1_ict_judas_london_TP100 | n=238 wr=9.2 avg=-6.9 pf=0.65 | n=240 wr=9.6 avg=-6.53 pf=0.67 |
| J2_london_judas_mss_TP50 | n=298 wr=27.2 avg=-1.43 pf=0.91 | n=301 wr=27.6 avg=-1.08 pf=0.93 |
| J2_london_judas_mss_TP100 | n=298 wr=13.8 avg=-1.2 pf=0.94 | n=301 wr=13.6 avg=-1.12 pf=0.94 |
| J3_london_judas_reject_TP50 | n=581 wr=25.5 avg=-2.66 pf=0.84 | n=585 wr=25.5 avg=-2.63 pf=0.84 |
| J3_london_judas_reject_TP100 | n=581 wr=13.9 avg=-1.3 pf=0.93 | n=585 wr=13.8 avg=-1.25 pf=0.93 |
| J4_ny_judas_mss_TP50 | n=368 wr=20.1 avg=-3.89 pf=0.76 | n=368 wr=20.1 avg=-3.89 pf=0.76 |
| J4_ny_judas_mss_TP100 | n=368 wr=11.4 avg=-2.19 pf=0.87 | n=368 wr=11.4 avg=-2.19 pf=0.87 |
funnel J1 old {'days': 809, 'sweeps': 746, 'close_back': 538, 'triggers': 238} new {'days': 818, 'sweeps': 755, 'close_back': 546, 'triggers': 240}

## ICT Judas SL40 TP100/150
| Row | Old | Clean |
|---|---|---|
| J1_ict_judas_london_TP100 | n=238 wr=15.1 avg=-6.36 pf=0.75 | n=240 wr=15.4 avg=-5.7 pf=0.77 |
| J1_ict_judas_london_TP150 | n=238 wr=9.7 avg=-7.84 pf=0.71 | n=240 wr=10.0 avg=-6.96 pf=0.74 |
| J2_london_judas_mss_TP100 | n=298 wr=17.8 avg=-1.72 pf=0.93 | n=301 wr=17.6 avg=-1.67 pf=0.93 |
| J2_london_judas_mss_TP150 | n=298 wr=11.7 avg=-2.23 pf=0.91 | n=301 wr=11.6 avg=-2.18 pf=0.91 |
| J3_london_judas_reject_TP100 | n=581 wr=18.2 avg=-0.7 pf=0.97 | n=585 wr=18.3 avg=-0.42 pf=0.98 |
| J3_london_judas_reject_TP150 | n=581 wr=11.2 avg=-2.34 pf=0.91 | n=585 wr=11.1 avg=-2.05 pf=0.92 |
| J4_ny_judas_mss_TP100 | n=368 wr=14.7 avg=-3.66 pf=0.84 | n=368 wr=14.7 avg=-3.66 pf=0.84 |
| J4_ny_judas_mss_TP150 | n=368 wr=9.2 avg=-4.02 pf=0.83 | n=368 wr=9.2 avg=-4.02 pf=0.83 |
funnel J1 old {'days': 809, 'sweeps': 746, 'close_back': 538, 'triggers': 238} new {'days': 818, 'sweeps': 755, 'close_back': 546, 'triggers': 240}

## ADR + 3DC + Quarters (train < 2026-11-01, test from 2026-11-01)

Event counts old: {"C3_adr": 469, "Q_OVR": 1200, "Q_HES": 1187, "Q_HALF": 1230, "Q_3DAY": 24, "Q_FAIL": 879, "Q_CONT": 1206, "Q_WAVE": 703}

Event counts clean: {"C3_adr": 195, "Q_OVR": 1207, "Q_HES": 1192, "Q_HALF": 1230, "Q_3DAY": 24, "Q_FAIL": 882, "Q_CONT": 1211, "Q_WAVE": 706}

| Model | Sweep positive in both halves (old) | (clean) | Qualified featured (old) | (clean) |
|---|---|---|---|---|
| C3_adr | 707/882 | 8/490 | True | False |
| Q_OVR | 53/288 | 1/240 | True | False |
| Q_HES | 8/288 | 8/240 | True | False |
| Q_HALF | 8/288 | 4/240 | False | False |
| Q_3DAY | 52/192 | 45/144 | False | False |
| Q_FAIL | 17/288 | 1/240 | True | False |
| Q_CONT | 40/288 | 12/240 | True | False |
| Q_WAVE | 14/240 | 16/240 | True | True |

| Row | Old D-candle | Clean rolled-up |
|---|---|---|
| Featured C3_adr | TR n=25 R=0.962; TE n=21 R=0.732; FULL n=46 R=0.857 pips=42.83 PF=3.36; months 5/5, pairs 7/9, qualified=True | TR n=30 R=0.405; TE n=27 R=0.188; FULL n=57 R=0.302 pips=12.09 PF=1.72; months 3/5, pairs 3/3, qualified=False |
| Featured Q_OVR | TR n=33 R=0.209; TE n=25 R=0.451; FULL n=58 R=0.314 pips=12.54 PF=1.69; months 4/5, pairs 7/8, qualified=True | TR n=121 R=0.041; TE n=74 R=0.042; FULL n=195 R=0.041 pips=1.11 PF=1.06; months 2/4, pairs 1/3, qualified=False |
| Featured Q_HES | TR n=53 R=0.271; TE n=30 R=0.041; FULL n=83 R=0.188 pips=7.51 PF=1.27; months 4/5, pairs 6/9, qualified=True | TR n=42 R=0.186; TE n=36 R=0.25; FULL n=78 R=0.216 pips=5.73 PF=1.41; months 3/5, pairs 3/5, qualified=False |
| Featured Q_HALF | TR n=51 R=0.088; TE n=32 R=0.421; FULL n=83 R=0.216 pips=-0.64 PF=0.99; months 3/5, pairs 5/8, qualified=False | TR n=35 R=0.086; TE n=35 R=0.092; FULL n=70 R=0.089 pips=2.4 PF=1.14; months 3/5, pairs 4/9, qualified=False |
| Featured Q_3DAY | TR n=10 R=0.344; TE n=5 R=0.344; FULL n=15 R=0.344 pips=13.77 PF=2.02; months 4/4, pairs 3/4, qualified=False | TR n=13 R=0.422; TE n=11 R=0.313; FULL n=24 R=0.372 pips=14.89 PF=2.39; months 4/4, pairs 3/4, qualified=False |
| Featured Q_FAIL | TR n=39 R=0.86; TE n=23 R=0.366; FULL n=62 R=0.677 pips=27.08 PF=1.95; months 4/5, pairs 6/9, qualified=True | TR n=55 R=0.186; TE n=30 R=0.015; FULL n=85 R=0.126 pips=5.04 PF=1.23; months 2/4, pairs 1/3, qualified=False |
| Featured Q_CONT | TR n=52 R=0.463; TE n=32 R=0.772; FULL n=84 R=0.58 pips=23.22 PF=1.81; months 4/5, pairs 6/9, qualified=True | TR n=34 R=0.391; TE n=21 R=0.539; FULL n=55 R=0.447 pips=2.83 PF=1.26; months 4/5, pairs 3/6, qualified=False |
| Featured Q_WAVE | TR n=376 R=0.014; TE n=327 R=0.035; FULL n=703 R=0.024 pips=6.13 PF=1.08; months 4/5, pairs 6/9, qualified=True | TR n=376 R=0.014; TE n=330 R=0.039; FULL n=706 R=0.026 pips=6.43 PF=1.09; months 4/5, pairs 6/9, qualified=True |
| Gemini pick G1 c3_adr_skip2 | TR n=25 R=1.038; TE n=21 R=0.437; FULL n=46 R=0.764 pips=38.18 PF=3.77; months 5/5, pairs 7/9, qualified=True | TR n=8 R=-0.325; TE n=10 R=-0.715; FULL n=18 R=-0.541 pips=-27.07 PF=0.29; months 0/4, pairs 2/8, qualified=False |
| Gemini pick G2 q_fail_align | TR n=39 R=1.146; TE n=23 R=0.297; FULL n=62 R=0.831 pips=22.43 PF=2.04; months 3/5, pairs 4/9, qualified=False | TR n=28 R=0.983; TE n=27 R=-0.62; FULL n=55 R=0.196 pips=5.3 PF=1.22; months 2/5, pairs 3/9, qualified=False |

| C3 baseline | Old | Clean |
|---|---|---|
| C3_adr / filter:all / SL27 / TP50 / exit:day | {"n": 468, "avgNet": 2.12, "avgNetR": 0.079, "pfNet": 1.14, "winRate": 29.9, "totalNet": 992.1, "avgRisk": 27.0} | {"n": 195, "avgNet": -10.39, "avgNetR": -0.385, "pfNet": 0.45, "winRate": 14.4, "totalNet": -2025.4, "avgRisk": 27.0} |
| C3_adr / filter:all / SL27 / TP100 / exit:day | {"n": 468, "avgNet": 5.36, "avgNetR": 0.199, "pfNet": 1.33, "winRate": 14.3, "totalNet": 2507.7, "avgRisk": 27.0} | {"n": 195, "avgNet": -8.5, "avgNetR": -0.315, "pfNet": 0.57, "winRate": 8.2, "totalNet": -1657.6, "avgRisk": 27.0} |
| C3_adr / filter:all / SL40 / TP100 / exit:day | {"n": 468, "avgNet": 7.76, "avgNetR": 0.194, "pfNet": 1.39, "winRate": 19.4, "totalNet": 3630.3, "avgRisk": 40.0} | {"n": 195, "avgNet": -8.23, "avgNetR": -0.206, "pfNet": 0.67, "winRate": 12.8, "totalNet": -1605.7, "avgRisk": 40.0} |
| C3_adr / filter:all / SL40 / TP150 / exit:day | {"n": 468, "avgNet": 10.1, "avgNetR": 0.252, "pfNet": 1.48, "winRate": 13.7, "totalNet": 4725.4, "avgRisk": 40.0} | {"n": 195, "avgNet": -4.94, "avgNetR": -0.124, "pfNet": 0.8, "winRate": 9.7, "totalNet": -963.9, "avgRisk": 40.0} |
| C3_adr / filter:all / SL40 / TP100 / exit:3d | {"n": 469, "avgNet": 6.13, "avgNetR": 0.153, "pfNet": 1.25, "winRate": 27.1, "totalNet": 2874.8, "avgRisk": 40.0} | {"n": 195, "avgNet": -7.55, "avgNetR": -0.189, "pfNet": 0.74, "winRate": 20.0, "totalNet": -1472.6, "avgRisk": 40.0} |

## Notes (Easy Street) + ICT Judas optimization (mostly no daily candles)

| Family | Old sweep positive both | Clean sweep positive both | Featured old | Featured clean |
|---|---|---|---|---|
| N1_notes_london | 663/3240 | 669/3240 | n=105 R=0.418 PF=1.47 | n=105 R=0.418 PF=1.47 |
| N2_notes_ny | 169/2160 | 169/2160 | n=76 R=0.182 PF=1.59 | n=76 R=0.182 PF=1.59 |
| J1_ict_judas_london | 0/270 | 0/270 | n=107 R=-0.088 PF=1.04 | n=107 R=-0.088 PF=1.04 |
| J2_london_judas_mss | 6/270 | 7/270 | n=153 R=0.095 PF=1.14 | n=154 R=0.097 PF=1.17 |
| J3_london_judas_reject | 8/270 | 7/270 | n=305 R=0.058 PF=1.1 | n=307 R=0.066 PF=1.11 |
| J4_ny_judas_mss | 0/270 | 0/270 | n=186 R=-0.001 PF=1.09 | n=186 R=-0.001 PF=1.09 |

## $500k account plan (rebuilt on clean data)

- Portfolio insample: old n=286 NetR/mo=+31.83 DD=-5.7R | clean n=149 NetR/mo=-1.81 DD=-21.8R win=28.9%
- Portfolio train: old n=159 NetR/mo=+30.51 DD=-5.7R | clean n=80 NetR/mo=+5.19 DD=-6.2R win=36.2%
- Portfolio test: old n=127 NetR/mo=+34.16 DD=-4.5R | clean n=69 NetR/mo=-11.21 DD=-21.8R win=20.3%

Clean bootstrap 2-month odds: risk 0.30%: P(target first) 0.0%, P(breach first) 4.0%; 0.40%: 0.1% / 14.4%; 0.50%: 0.7% / 26.4%; 0.75%: 4.7% / 49.0%.

## Alert Worker weekly levels (live check 2026-12-22 13:00 UTC)

- Method: 15m candles rolled up from last Sunday 00:00 UTC - 7 days to now (was E8 D candles).
- 12 selected pairs: all 12 last-week high and low match a fresh 15m roll-up exactly.
- Changed levels: GBPJPY high 208.61 -> 208.842; GBPUSD high 1.29219 -> 1.29228; GBPCAD high 1.85792 -> 1.85924. Others exact or same.
- Pair selection (12 pairs) and alert history (8 alerts) kept; no test alert sent on rebuild.
