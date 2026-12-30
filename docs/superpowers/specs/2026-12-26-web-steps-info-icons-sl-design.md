# Web pages: 6-step flow, click-for-info icons, Pattern Agent stop loss 27-30 pips (max 40) (design + build)

Date: 2026-12-26 03:15 UTC
Status: BUILT and DEPLOYED 2026-12-26 03:14:34 UTC (phone server pid 16924).

## Request

User (2026-12-26 02:52 UTC): "everything looks good but a beginner will be
overwhelmed on the data so a lot of information that explains certain
things should have like a eye icon information icon and it's up to the
user to click the icon and receive information that way the web page is
more simpler and less cluttered.. it would be simpler to arrange
everything as in step one all the way up to the final step to pretty much
find a trade analysis or find a trade setup the box and everything that's
just extra features because the signals are used to be a guide the bot is
to formulate more back testing things and please be sure that the bot stop
loss is around 27 to 30 pips the highest amount can go to 40 pips cuz I
see that the stop loss is getting hit a little bit too much"

## 1. Info icons: less text on the page, click for help

- The page-level "What this means" card is gone. Under the page sub line
  there is now a small pill button with an eye icon, "What this means"
  (`helpBtn("what")`). Tap -> popup with the page's help list.
- Section help: a round info button (`infoBtn(key, label)`) next to the
  section heading (inside the heading, so it stays on the same line).
  Tap -> popup with the old legend / note for that section.
- Static notes and legends that were visible on the page moved into
  hidden `<div class="infosrc" id="info-<key>" data-title="...">` panels
  at the end of `<main>` (`infoPanel(key, title, html)`). The visible
  page text is now headings, numbers and buttons only.
- One popup for all 8 pages (in `SHELL_JS` of `ui_theme.mjs`): dark
  card (`.imask` backdrop + `.ibox`), header with title + close button,
  body scrolled, tap the backdrop or press Escape to close. Body gets
  class `info-open` while open.
- Some dynamic blocks stay visible because they hold live numbers; only
  their static explanation moved: pattern `#runNote`, `#filterStat`,
  `#pairsNote` (JS text), tracker "Rules used" (JS fills `#info-rules`,
  shown in the popup), tracker "This week" tables (one short data line
  stays; the "how to read" text moved into the popup).

## 2. 6-step trade setup flow + 2 extra tools

Order (the signals are the guide; the bot is for more backtesting):

| Step | Page | Route | What the user does |
|---|---|---|---|
| 1 | News | `/news` | Check the calendar: high-impact events and times. |
| 2 | Asia Report | `/asia` | Read the Asia bias for each pair. |
| 3 | High Low | `/` | Check price against the key levels. |
| 4 | Tracker | `/tracker` | Check the 3-day cycle and the ADR ladder. |
| 5 | Pattern Agent | `/pattern` | Read the signal: setup, target and stop. |
| 6 | Trade Plan | `/trade-plan` | Check the plan step, lots and target. |

Extra tools (not part of the 6 steps): Box Sweeps (`/box`), AI Desk
(`/desk`).

- Sidebar / phone Menu: two groups, "Trade setup steps" (numbered circles
  1-6) and "Extra tools" (icons).
- Every page: small chip above the h1: "Step N of 6" (extra tools: "Extra
  tool"), and a "next step" card at the bottom (`stepNextCard`): next
  step name + one line + button, link back, and for step 6 "end of the 6
  steps" + start again at step 1; for extra tools "Extra tool" + start at
  step 1.
- Home `/` also had a "Find a trade setup in 6 steps" block
  (`stepsBlock`) under the page head: 6 cards in order, the current step
  (3) marked "you are here", with its own info help. **Removed
  2026-12-27 22:20 UTC** (it linked to other pages; the Menu / sidebar
  and the app Pages screen select pages). Home is still step 3.

## 3. Pattern Agent stop loss rule: 27-30 pips, max 40

Why: live scans on the phone showed stops 5.8, 10.4 and 14.1 pips on M15
scans (all 3 graded scans hit SL) and 84.8-101 pips on H8/H1 scans.

- Constants in `alerts/pattern_agent.mjs`: `PATTERN_SL_MIN_PIPS = 27`,
  `PATTERN_SL_BEST_MAX_PIPS = 30`, `PATTERN_SL_MAX_PIPS = 40`.
- Brief carries `slMinPips: 27`, `slBestMaxPips: 30`, `slMaxPips: 40`.
- Both system prompts (Gemini + local) state the hard rule: stop 27-30
  pips from live (aim 27-30), never closer than 27, never more than 40;
  if the pattern needs a wider stop, answer bias NONE; the rule overrides
  the stop words in the setup rules (for example "stop under the W low").
- `validatePatternAnswer` rejects a reply with `sl too close: X pips
  (need 27-30, max 40)` or `sl too wide: X pips (need 27-30, max 40)`.
  The existing one-retry loop then sends the error back to the model with
  the rule; no auto-repair, no clamp. If the retry fails, the scan is not
  saved (same as before).
- The Pattern Agent page sub line shows "Stop loss: 27-30 pips. Max 40.",
  and the "Open scans" / "What this means" popups explain the rule.
- Not changed: grading, record, blend, weekly review.

## Files

- `alerts/ui_theme.mjs`: `STEPS`, `EXTRAS`, `PAGES`, `infoBtn`, `helpBtn`,
  `infoPanel`, `stepChip`, `stepNextCard`, nav sections,
  info popup JS + CSS.
- 8 page modules: `high_low_page.mjs`, `news_calendar.mjs`,
  `asia_report.mjs`, `adr_tracker.mjs`, `box_alert.mjs`,
  `trade_plan.mjs`, `pattern_page.mjs`, `desk_page.mjs` (HTML/text only;
  all ids, APIs and JS hooks kept).
- `alerts/pattern_agent.mjs`: stop loss rule (constants, prompts, brief,
  check, retry text).
- `alerts/pattern-test.mjs`: fixtures at 27 / 30 pips; new checks for 26
  rejected, 27 accepted, 40 accepted, 41 rejected, SHORT 41 rejected,
  brief fields, both prompts, retry text.

## Checks (2026-12-26 03:10-03:13 UTC)

- `node --check` on all 10 edited modules: ok.
- `alerts/`: news-test 132/132, asia-report-test, tracker-test,
  box-test, trade-plan-test, desk-test, phone-server-test, test.mjs,
  local-ai-test, widget-layout-test all pass.
- `node alerts/pattern-test.mjs` (repo root): all pass.
- Static check of all 8 rendered pages: no `${`, no visible `.what` card,
  no old fx classes, step chip, next card, help button, info panels;
  every info button has a panel; all inline scripts parse.
- Phone: 10 files uploaded (backups `*.bak-info`), sha256 matched,
  `node --check` ok; `SVDIR=$PREFIX/var/service sv restart btmmhack-server`
  03:14:34 UTC -> pid 16924; all 8 pages HTTP 200 with the right chip
  ("Step 1 of 6" ... "Step 6 of 6", "Extra tool" for /box and /desk),
  info buttons and popup JS; `/api/status`, `/api/tracker`, `/api/box`,
  `/api/news`, `/api/asia-report`, `/api/trade-plan`, `/api/desk/state`,
  `/api/pattern/bot` HTTP 200; tick ok after restart.
- Not seen: the look and the tap behaviour of the popups and the new
  flow on the phone screen (the user checks). No AI scan was run
  (`pattern_bot.pairs` is empty, no Pattern Agent widget on the home
  screen), so the new stop loss rule was not seen on a live scan yet.
  No Android app change.

## Follow-up 2026-12-27 22:20 UTC

- User: "there shouldn't be no links to any other pages since we already
  have tabs and a designated area to select other pages to begin with"
  (reply to the 3 drawn options for the High Low block; none built).
- Removed `stepsBlock("home")` from `high_low_page.mjs` and
  `stepsBlock` / `stepsHelpHtml` + `.steps` / `.stepgrid` / `.stepcard`
  CSS from `ui_theme.mjs`. Step chip and bottom next-step card stay.
  Uploaded with `.bak-stepblock` backups, server restarted, live `/` 200
  with the block gone; all 10 pages 200. Not seen on the phone screen.

Research UI only. Not financial advice.
