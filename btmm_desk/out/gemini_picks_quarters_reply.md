VERDICT: CAUTION
CONTEXT: Train results show strong net R in C3_adr and Q_FAIL using strict filters like dc_skip2_adrnear and dc_align, though low win rates (20-32%) require thick skin. Look-ahead risk exists if "dc_align" uses day-of close states prematurely rather than completed prior day tags.
AGAINST:
- Low win rates across most top picks (12-32%) stress drawdown limits.
- Q_WAVE risk sizing (~200 pips) violates standard BTMM 27-pip risk rules.
- Small sample sizes (n=25 to n=39) on filtered sets risk overfitting.
- Relying on multi-day holds (exit:3d) exposes positions to weekend gap risk.

NUMBERS CHECK: ok

PICK 1: name=c3_adr_skip2 | model=C3_adr | filter=dc_skip2_adrnear | side=both | sl=fixed50 | tp=near | exit=day
PICK 2: name=q_fail_align | model=Q_FAIL | filter=dc_align | side=both | sl=fixed27 | tp=tgt | exit=3d

WHAT CHANGES MY MIND: A negative net R or profit factor below 1.2 on the hidden test set would invalidate these train-half filters.
