package com.btmmhack.adrwidget;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * AI Desk TRADE panel views (v3.52; build 2 v3.57), built in code. Compact
 * floating controls like the Trade Manager 4 Pro order window: every control is
 * its own solid rounded chip over transparent gaps; no outer card, no dim
 * behind the ticket (the window background is transparent in MODE_TRADE). Width
 * 176 dp at rest. Sub-screens: order details pod + keypad (same ticket), pair
 * picker, arm confirm, confirm sheet, result sheet; build 2 adds the MARKET /
 * LIMIT / STOP switch with a PRICE field, the ORDERS pod (CANCEL per working
 * order), the POSITIONS pod (CLOSE per position, CLOSE ALL), and the action
 * confirm / sending / result sheets. Calls back into AiDeskService only.
 * Manual orders and position actions on the E8 SIM account; not financial advice.
 */
final class TradePanelOverlay {
    static final int NAVY = AiDeskOverlay.NAVY;
    static final int NAVY_2 = AiDeskOverlay.NAVY_2;
    static final int NAVY_LINE = AiDeskOverlay.NAVY_LINE;
    static final int TX = 0xFFE6EDF6;
    static final int TX_DIM = 0xFF8C9CB4;
    static final int RED = 0xFFD64545;
    static final int GREEN = 0xFF1E9658;
    static final int BLUE = 0xFF2E7BD6;
    static final int AMBER = 0xFFB07912;
    static final int ROSE = 0xFFC84682;
    static final int GREEN_TX = 0xFF6FE0A6;
    static final int BLUE_TX = 0xFF8BC2FF;
    static final int RED_TX = 0xFFF08A96;
    static final int AMBER_TX = 0xFFF3C26B;
    static final int PURPLE = AiDeskOverlay.PURPLE;
    static final int STRIP_BG = 0xFF3B2C10;
    static final int STRIP_LINE = 0xFF8A5A12;
    // One list row: padding 3 + line 14 + gap 1 + line 18 + padding 3 = 39 dp.
    static final int ITEM_H = 39;

    private TradePanelOverlay() {}

    /** Snapshot of the trade UI state that the service hands to build(). */
    static final class Ui {
        String screen = TradePanel.SCREEN_LOADING;
        TradePanel.View view;
        TradePanel.WatchRow row;
        String lots = "0.01";
        String sl = "";
        String tp = "";
        String type = TradePanel.ORDER_TYPE_MARKET;
        String price = "";
        String activeField;
        boolean formOpen;
        boolean keypadOpen;
        String reason;
        String pairPref = "";
        int scrollY;
        boolean armBusy;
        boolean checking;
        TradePanel.Confirm confirm;
        TradePanel.Attempt result;
        String resultExtra;
        TradePanel.ActionConfirm actionConfirm;
        TradePanel.TradeAction action;
        long nowSec;
    }

    // ---------- small helpers ----------

    private static int dp(Context c, float v) {
        return AiDeskOverlay.dp(c, v);
    }

    private static LinearLayout.LayoutParams lp(Context c, float wDp, float hDp) {
        return new LinearLayout.LayoutParams(dp(c, wDp), hDp < 0 ? LinearLayout.LayoutParams.WRAP_CONTENT : dp(c, hDp));
    }

    private static LinearLayout.LayoutParams lpTop(Context c, float wDp, float hDp, float topDp) {
        LinearLayout.LayoutParams p = lp(c, wDp, hDp);
        p.topMargin = dp(c, topDp);
        return p;
    }

    private static LinearLayout.LayoutParams lpLeft(Context c, float wDp, float hDp, float leftDp) {
        LinearLayout.LayoutParams p = lp(c, wDp, hDp);
        p.leftMargin = dp(c, leftDp);
        return p;
    }

    private static LinearLayout.LayoutParams weight(Context c, float wWeight, float hDp, float leftDp, float topDp) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, hDp < 0 ? LinearLayout.LayoutParams.WRAP_CONTENT : dp(c, hDp), wWeight);
        p.leftMargin = dp(c, leftDp);
        p.topMargin = dp(c, topDp);
        return p;
    }

    private static TextView chip(Context c, String s, float sp, int fill, int strokeDp, int strokeCol, int txCol, boolean bold) {
        TextView t = AiDeskOverlay.tv(c, s, sp, txCol, bold);
        t.setBackground(AiDeskOverlay.box(fill, 6f, strokeDp, strokeCol, c));
        t.setGravity(Gravity.CENTER);
        t.setSingleLine(true);
        t.setEllipsize(TextUtils.TruncateAt.END);
        t.setPadding(dp(c, 2), 0, dp(c, 2), 0);
        return t;
    }

    private static LinearLayout row(Context c) {
        LinearLayout r = new LinearLayout(c);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER_VERTICAL);
        return r;
    }

    private static LinearLayout col(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    private static FrameLayout.LayoutParams rootLp(Context c, int wDp) {
        return new FrameLayout.LayoutParams(dp(c, wDp), LinearLayout.LayoutParams.WRAP_CONTENT);
    }

    /** Amber reason strip (replaces the footer lines on the ticket while present). */
    private static TextView reasonStrip(Context c, String reason) {
        TextView strip = AiDeskOverlay.tv(c, reason, 6.8f, AMBER_TX, false);
        strip.setBackground(AiDeskOverlay.box(STRIP_BG, 5f, 1f, STRIP_LINE, c));
        strip.setPadding(dp(c, 5), dp(c, 3), dp(c, 5), dp(c, 3));
        strip.setMaxLines(3);
        strip.setLineSpacing(dp(c, 1), 1f);
        return strip;
    }

    /** Pod header row: title chip (flex) + close chip (20 dp). */
    private static LinearLayout listHeader(Context c, String title, String closeDesc, View.OnClickListener closeClick) {
        LinearLayout head = row(c);
        TextView t = chip(c, title, 7f, NAVY_2, 1, NAVY_LINE, TX, true);
        t.setGravity(Gravity.CENTER_VERTICAL);
        t.setPadding(dp(c, 6), 0, dp(c, 4), 0);
        head.addView(t, weight(c, 1f, 20, 0, 0));
        TextView close = chip(c, "\u00d7", 10.5f, NAVY_2, 1, NAVY_LINE, TX, true);
        close.setContentDescription(closeDesc);
        close.setOnClickListener(closeClick);
        head.addView(close, lpLeft(c, 20, 20, 3));
        return head;
    }

    /** Pair precision for a symbol from the watch list (2 when unknown). */
    private static int precFor(Ui ui, String symbol) {
        if (ui.view != null && symbol != null) {
            for (int i = 0; i < ui.view.watch.size(); i++) {
                TradePanel.WatchRow w = ui.view.watch.get(i);
                if (symbol.equals(w.e8)) return w.prec;
            }
        }
        return 2;
    }

    /** Small line arrow: 0 = down, 1 = up. */
    static final class ArrowView extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final int down;

        ArrowView(Context c, boolean down, int color) {
            super(c);
            this.down = down ? 1 : 0;
            float d = c.getResources().getDisplayMetrics().density;
            p.setColor(color);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeJoin(Paint.Join.ROUND);
            p.setStrokeWidth(Math.max(2f, 1.3f * d));
        }

        @Override
        protected void onDraw(Canvas cv) {
            float w = getWidth();
            float h = getHeight();
            Path path = new Path();
            if (down == 1) {
                path.moveTo(w * 0.14f, h * 0.32f);
                path.lineTo(w * 0.5f, h * 0.72f);
                path.lineTo(w * 0.86f, h * 0.32f);
            } else {
                path.moveTo(w * 0.14f, h * 0.68f);
                path.lineTo(w * 0.5f, h * 0.28f);
                path.lineTo(w * 0.86f, h * 0.68f);
            }
            cv.drawPath(path, p);
        }
    }

    // ---------- entry ----------

    static View build(AiDeskService svc, Ui ui) {
        if (ui == null) return null;
        String sc = ui.screen == null ? TradePanel.SCREEN_LOADING : ui.screen;
        if (TradePanel.SCREEN_LOADING.equals(sc)) return buildLoading(svc, ui);
        if (TradePanel.SCREEN_PAIR.equals(sc)) return buildPair(svc, ui);
        if (TradePanel.SCREEN_ARM.equals(sc)) return buildArm(svc, ui);
        if (TradePanel.SCREEN_CONFIRM.equals(sc) || TradePanel.SCREEN_SENDING.equals(sc)) return buildConfirm(svc, ui);
        if (TradePanel.SCREEN_RESULT.equals(sc)) return buildResult(svc, ui);
        if (TradePanel.SCREEN_ORDERS.equals(sc)) return buildOrders(svc, ui);
        if (TradePanel.SCREEN_POSITIONS.equals(sc)) return buildPositions(svc, ui);
        if (TradePanel.SCREEN_ACTION_CONFIRM.equals(sc) || TradePanel.SCREEN_ACTION_SENDING.equals(sc)) return buildActionConfirm(svc, ui);
        if (TradePanel.SCREEN_ACTION_RESULT.equals(sc)) return buildActionResult(svc, ui);
        return buildTicket(svc, ui);
    }

    // ---------- loading / first-load error chip ----------

    private static View buildLoading(final AiDeskService svc, Ui ui) {
        Context c = svc;
        LinearLayout box = col(c);
        box.setBackground(AiDeskOverlay.box(NAVY, 8f, 1f, NAVY_LINE, c));
        box.setGravity(Gravity.CENTER);
        box.setPadding(dp(c, 8), dp(c, 8), dp(c, 8), dp(c, 8));
        box.setLayoutParams(rootLp(c, 176));
        boolean err = ui.reason != null && ui.reason.length() > 0;
        TextView t = AiDeskOverlay.tv(c, err ? ui.reason : "Loading...", err ? 7.4f : 9f, err ? AMBER_TX : TX, !err);
        t.setGravity(Gravity.CENTER);
        t.setMaxLines(3);
        t.setEllipsize(TextUtils.TruncateAt.END);
        box.addView(t);
        if (err) {
            TextView r = AiDeskOverlay.tv(c, "Tap to retry", 6.5f, TX_DIM, false);
            r.setGravity(Gravity.CENTER);
            box.addView(r, lpTop(c, LinearLayout.LayoutParams.WRAP_CONTENT, -1, 3));
            box.setClickable(true);
            box.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeRefresh();
                }
            });
        }
        box.setMinimumHeight(dp(c, 40));
        return box;
    }

    // ---------- resting ticket (compact pod) ----------

    private static View buildTicket(final AiDeskService svc, Ui ui) {
        Context c = svc;
        final boolean on = ui.reason == null;
        final String type = TradePanel.normOrderType(ui.type);
        final boolean pending = TradePanel.isPendingType(type);
        LinearLayout root = col(c);
        root.setBackgroundColor(Color.TRANSPARENT);
        root.setLayoutParams(rootLp(c, 176));

        // order details pod at the top, then the keypad, then the ticket controls
        if (ui.formOpen) root.addView(buildDetails(svc, ui), lp(c, 176, -1));
        if (ui.formOpen && ui.keypadOpen && ui.activeField != null) root.addView(buildKeypad(svc, ui), lpTop(c, 176, -1, 3));

        // header chips (22 dp)
        LinearLayout head = row(c);
        LinearLayout pair = row(c);
        pair.setBackground(AiDeskOverlay.box(NAVY_2, 6f, 1f, NAVY_LINE, c));
        pair.setPadding(dp(c, 6), 0, dp(c, 4), 0);
        pair.setClickable(true);
        pair.setContentDescription("Choose pair");
        pair.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onTradePairOpen();
            }
        });
        TextView pairTv = AiDeskOverlay.tv(c, ui.row == null ? "\u2014" : ui.row.name, 8.6f, TX, true);
        pairTv.setSingleLine(true);
        pairTv.setEllipsize(TextUtils.TruncateAt.END);
        pair.addView(pairTv, weight(c, 1f, -1, 0, 0));
        pair.addView(new ArrowView(c, true, TX), lpLeft(c, 7, 5, 2));
        head.addView(pair, weight(c, 1f, 22, 0, 0));

        // SIM chip (30 dp), green dot when the active account is a SIM account
        LinearLayout sim = row(c);
        sim.setBackground(AiDeskOverlay.box(NAVY_2, 6f, 1f, NAVY_LINE, c));
        sim.setGravity(Gravity.CENTER);
        boolean simOk = ui.view != null && ui.view.account != null && "SIM".equals(ui.view.account.kind) && ui.view.account.name != null && ui.view.account.name.length() > 0;
        View dot = new View(c);
        dot.setBackground(AiDeskOverlay.box(simOk ? AiDeskOverlay.GREEN_DOT : 0xFF64748B, 2.5f, 0, 0, c));
        sim.addView(dot, lp(c, 5, 5));
        TextView simTv = AiDeskOverlay.tv(c, "SIM", 6.6f, TX, true);
        sim.addView(simTv, lpLeft(c, LinearLayout.LayoutParams.WRAP_CONTENT, -1, 3));
        head.addView(sim, lpLeft(c, 30, 22, 3));

        // trading chip (34 dp): ON green / OFF amber / KILL rose
        String state = TradePanel.stateChip(ui.view);
        int stateBg = "ON".equals(state) ? GREEN : ("KILL".equals(state) ? ROSE : AMBER);
        TextView trade = chip(c, state, 7f, stateBg, 0, 0, Color.WHITE, true);
        trade.setContentDescription("Trading switch " + state);
        if (ui.armBusy) trade.setAlpha(0.5f);
        trade.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onTradeTrading();
            }
        });
        head.addView(trade, lpLeft(c, 34, 22, 3));

        // close chip (20 dp)
        TextView close = chip(c, "\u00d7", 11f, NAVY_2, 1, NAVY_LINE, TX, true);
        close.setContentDescription("Close trade panel");
        close.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onTradeClose();
            }
        });
        head.addView(close, lpLeft(c, 20, 22, 3));
        root.addView(head, ui.formOpen ? lpTop(c, 176, 22, 3) : lp(c, 176, 22));

        // order type chips (20 dp): MARKET | LIMIT | STOP (build 2)
        LinearLayout types = row(c);
        String[] tt = { TradePanel.ORDER_TYPE_MARKET, TradePanel.ORDER_TYPE_LIMIT, TradePanel.ORDER_TYPE_STOP };
        for (int i = 0; i < tt.length; i++) {
            final String t = tt[i];
            boolean sel = t.equals(type);
            TextView tc = chip(c, t, 6.8f, sel ? BLUE : NAVY_2, sel ? 0 : 1, sel ? 0 : NAVY_LINE, sel ? Color.WHITE : TX_DIM, sel);
            tc.setContentDescription("Order type " + t);
            tc.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeType(t);
                }
            });
            if (i == 0) types.addView(tc, weight(c, 1f, 20, 0, 0));
            else types.addView(tc, weight(c, 1f, 20, 3, 0));
        }
        root.addView(types, lpTop(c, 176, 20, 3));

        // quote blocks + blue spread block + SELL / BUY
        LinearLayout quote = row(c);
        quote.setGravity(Gravity.TOP);
        LinearLayout left = col(c);
        WatchRowText wt = watchText(ui, true);
        WatchRowText wa = watchText(ui, false);
        left.addView(quoteBlock(c, "BID", wt.price), lp(c, 56, 25));
        TextView sell = chip(c, "SELL", 7.4f, RED, 0, 0, Color.WHITE, true);
        sell.setContentDescription(pending ? "Sell limit or stop" : "Sell market");
        if (!on) {
            sell.setAlpha(0.4f);
            sell.setClickable(false);
        } else {
            sell.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeSide("SELL");
                }
            });
        }
        left.addView(sell, lpTop(c, 56, 29, 2));
        quote.addView(left, lp(c, 56, 56));

        LinearLayout spread = col(c);
        spread.setBackground(AiDeskOverlay.box(BLUE, 6f, 0, 0, c));
        spread.setGravity(Gravity.CENTER);
        TextView spv = AiDeskOverlay.tv(c, ui.row == null ? "\u2014" : TradePanel.spreadText(ui.row.bid, ui.row.ask, ui.row.pip), 9.5f, Color.WHITE, true);
        spread.addView(spv);
        spread.addView(AiDeskOverlay.tv(c, "SPREAD", 5.8f, 0xFFEAF1FB, false), lpTop(c, LinearLayout.LayoutParams.WRAP_CONTENT, -1, 2));
        quote.addView(spread, lpLeft(c, 58, 56, 3));

        LinearLayout right = col(c);
        right.addView(quoteBlock(c, "ASK", wa.price), lp(c, 56, 25));
        TextView buy = chip(c, "BUY", 7.4f, GREEN, 0, 0, Color.WHITE, true);
        buy.setContentDescription(pending ? "Buy limit or stop" : "Buy market");
        if (!on) {
            buy.setAlpha(0.4f);
            buy.setClickable(false);
        } else {
            buy.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeSide("BUY");
                }
            });
        }
        right.addView(buy, lpTop(c, 56, 29, 2));
        quote.addView(right, lpLeft(c, 56, 56, 3));
        root.addView(quote, lpTop(c, 176, 56, 3));

        // amber reason strip (replaces the footer lines while present)
        boolean hasReason = ui.reason != null && ui.reason.length() > 0;
        if (hasReason) root.addView(reasonStrip(c, ui.reason), lpTop(c, 176, -1, 3));

        // field chips (22 dp tall each)
        if (!pending) {
            // market (build 1): LOTS 57, SL 44, TP 44, chevron 22, gaps 3
            LinearLayout chips = row(c);
            TextView lots = chip(c, TradePanel.lotsChip(ui.lots), 7f, NAVY_2, activeBorder(ui, "lots") ? 2 : 1, activeBorder(ui, "lots") ? PURPLE : NAVY_LINE, TX, true);
            lots.setContentDescription("Lots");
            lots.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeField("lots");
                }
            });
            chips.addView(lots, lp(c, 57, 22));
            final boolean slOff = ui.sl == null || ui.sl.trim().length() == 0;
            TextView sl = chip(c, TradePanel.slChip(ui.sl), 6.7f, NAVY_2, activeBorder(ui, "sl") ? 2 : 1, activeBorder(ui, "sl") ? PURPLE : NAVY_LINE, slOff ? TX_DIM : TX, !slOff);
            sl.setContentDescription("Stop loss");
            sl.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeField("sl");
                }
            });
            chips.addView(sl, lpLeft(c, 44, 22, 3));
            final boolean tpOff = ui.tp == null || ui.tp.trim().length() == 0;
            TextView tp = chip(c, TradePanel.tpChip(ui.tp), 6.7f, NAVY_2, activeBorder(ui, "tp") ? 2 : 1, activeBorder(ui, "tp") ? PURPLE : NAVY_LINE, tpOff ? TX_DIM : TX, !tpOff);
            tp.setContentDescription("Take profit");
            tp.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeField("tp");
                }
            });
            chips.addView(tp, lpLeft(c, 44, 22, 3));
            chips.addView(chevron(svc, ui), lpLeft(c, 22, 22, 3));
            root.addView(chips, lpTop(c, 176, 22, hasReason ? 3 : 0));
        } else {
            // limit / stop: row A = LOTS 57 + PRICE flex + chevron 22; row B = SL + TP
            LinearLayout rowA = row(c);
            TextView lots = chip(c, TradePanel.lotsChip(ui.lots), 7f, NAVY_2, activeBorder(ui, "lots") ? 2 : 1, activeBorder(ui, "lots") ? PURPLE : NAVY_LINE, TX, true);
            lots.setContentDescription("Lots");
            lots.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeField("lots");
                }
            });
            rowA.addView(lots, lp(c, 57, 22));
            final boolean priceOff = ui.price == null || ui.price.trim().length() == 0;
            TextView price = chip(c, TradePanel.priceChip(type, ui.price), 6.7f, NAVY_2, activeBorder(ui, "price") ? 2 : 1, activeBorder(ui, "price") ? PURPLE : NAVY_LINE, priceOff ? TX_DIM : TX, !priceOff);
            price.setContentDescription(pending ? type + " price" : "Price");
            price.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeField("price");
                }
            });
            rowA.addView(price, weight(c, 1f, 22, 3, 0));
            rowA.addView(chevron(svc, ui), lpLeft(c, 22, 22, 3));
            root.addView(rowA, lpTop(c, 176, 22, hasReason ? 3 : 0));

            LinearLayout rowB = row(c);
            final boolean slOff = ui.sl == null || ui.sl.trim().length() == 0;
            TextView sl = chip(c, TradePanel.slChip(ui.sl), 6.7f, NAVY_2, activeBorder(ui, "sl") ? 2 : 1, activeBorder(ui, "sl") ? PURPLE : NAVY_LINE, slOff ? TX_DIM : TX, !slOff);
            sl.setContentDescription("Stop loss");
            sl.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeField("sl");
                }
            });
            rowB.addView(sl, weight(c, 1f, 22, 0, 0));
            final boolean tpOff = ui.tp == null || ui.tp.trim().length() == 0;
            TextView tp = chip(c, TradePanel.tpChip(ui.tp), 6.7f, NAVY_2, activeBorder(ui, "tp") ? 2 : 1, activeBorder(ui, "tp") ? PURPLE : NAVY_LINE, tpOff ? TX_DIM : TX, !tpOff);
            tp.setContentDescription("Take profit");
            tp.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeField("tp");
                }
            });
            rowB.addView(tp, weight(c, 1f, 22, 3, 0));
            root.addView(rowB, lpTop(c, 176, 22, 3));
        }

        // lists row (20 dp): ORDERS n | POSITIONS n (build 2)
        final boolean hasView = ui.view != null;
        LinearLayout lists = row(c);
        TextView ordChip = chip(c, TradePanel.ordersChip(ui.view), 6.8f, NAVY_2, 1, NAVY_LINE, hasView ? TX : TX_DIM, true);
        ordChip.setContentDescription("Working orders");
        TextView posChip = chip(c, TradePanel.positionsChip(ui.view), 6.8f, NAVY_2, 1, NAVY_LINE, hasView ? TX : TX_DIM, true);
        posChip.setContentDescription("Open positions");
        if (hasView) {
            ordChip.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeOrdersOpen();
                }
            });
            posChip.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradePositionsOpen();
                }
            });
        } else {
            ordChip.setAlpha(0.4f);
            posChip.setAlpha(0.4f);
        }
        lists.addView(ordChip, weight(c, 1f, 20, 0, 0));
        lists.addView(posChip, weight(c, 1f, 20, 3, 0));
        root.addView(lists, lpTop(c, 176, 20, 3));

        // two dim footer lines (no background), hidden while the amber strip shows
        if (!hasReason) {
            LinearLayout foot = col(c);
            TextView f1 = AiDeskOverlay.tv(c, TradePanel.footerLine(ui.view, ui.row, ui.nowSec), 4.7f, TX_DIM, false);
            f1.setSingleLine(true);
            f1.setEllipsize(TextUtils.TruncateAt.END);
            TextView f2 = AiDeskOverlay.tv(c, TradePanel.roomLine(ui.view), 4.7f, TX_DIM, false);
            f2.setSingleLine(true);
            f2.setEllipsize(TextUtils.TruncateAt.END);
            foot.addView(f1, lp(c, 176, 10));
            foot.addView(f2, lp(c, 176, 10));
            root.addView(foot, lpTop(c, 176, 20, 2));
        }
        return root;
    }

    /** Order details chevron chip (22 x 22). */
    private static FrameLayout chevron(final AiDeskService svc, Ui ui) {
        Context c = svc;
        FrameLayout chev = new FrameLayout(c);
        chev.setBackground(AiDeskOverlay.box(NAVY_2, 6f, 1f, ui.formOpen ? PURPLE : NAVY_LINE, c));
        chev.setClickable(true);
        chev.setContentDescription(ui.formOpen ? "Hide order details" : "Show order details");
        chev.addView(new ArrowView(c, !ui.formOpen, TX), new FrameLayout.LayoutParams(dp(c, 8), dp(c, 6), Gravity.CENTER));
        chev.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onTradeToggleForm();
            }
        });
        return chev;
    }

    private static final class WatchRowText {
        String price;
    }

    private static WatchRowText watchText(Ui ui, boolean bid) {
        WatchRowText w = new WatchRowText();
        TradePanel.WatchRow r = ui.row;
        if (r == null || !r.live) {
            w.price = "\u2014";
        } else if (bid) {
            w.price = r.bid == null ? "\u2014" : TradePanel.fmtPrice(r.bid, r.prec);
        } else {
            w.price = r.ask == null ? "\u2014" : TradePanel.fmtPrice(r.ask, r.prec);
        }
        return w;
    }

    private static boolean activeBorder(Ui ui, String field) {
        return ui.keypadOpen && field.equals(ui.activeField);
    }

    private static View quoteBlock(Context c, String label, String price) {
        LinearLayout b = col(c);
        b.setBackground(AiDeskOverlay.box(NAVY, 6f, 1f, NAVY_LINE, c));
        b.setGravity(Gravity.CENTER);
        b.addView(AiDeskOverlay.tv(c, label, 5.6f, TX_DIM, true));
        TextView p = AiDeskOverlay.tv(c, price, 7.6f, Color.WHITE, true);
        p.setSingleLine(true);
        p.setEllipsize(TextUtils.TruncateAt.END);
        b.addView(p, lpTop(c, LinearLayout.LayoutParams.WRAP_CONTENT, -1, 1));
        return b;
    }

    // ---------- order details pod ----------

    private static View buildDetails(final AiDeskService svc, Ui ui) {
        Context c = svc;
        final String type = TradePanel.normOrderType(ui.type);
        final boolean pending = TradePanel.isPendingType(type);
        LinearLayout pod = col(c);
        pod.setBackgroundColor(Color.TRANSPARENT);
        pod.setLayoutParams(rootLp(c, 176));

        // header 20 dp: ORDER / LIMIT / STOP chip + HIDE chip
        LinearLayout head = row(c);
        TextView order = chip(c, pending ? type : "ORDER", 7f, PURPLE, 0, 0, Color.WHITE, true);
        head.addView(order, lp(c, 46, 20));
        View sp = new View(c);
        head.addView(sp, weight(c, 1f, 1, 0, 0));
        LinearLayout hide = row(c);
        hide.setBackground(AiDeskOverlay.box(NAVY_2, 6f, 1f, NAVY_LINE, c));
        hide.setGravity(Gravity.CENTER);
        hide.setClickable(true);
        hide.setContentDescription("Hide order details");
        hide.addView(AiDeskOverlay.tv(c, "HIDE", 6.8f, TX, true));
        hide.addView(new ArrowView(c, false, TX), lpLeft(c, 7, 5, 3));
        hide.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onTradeHideForm();
            }
        });
        head.addView(hide, lp(c, 48, 20));
        pod.addView(head, lp(c, 176, 20));

        // PRICE row (limit / stop only)
        if (pending) pod.addView(priceRow(svc, ui, "price", type + " PRICE"), lpTop(c, 176, 24, 3));

        // LOTS row: label 34, minus 24, value flex, plus 24
        LinearLayout lotsRow = row(c);
        lotsRow.addView(chip(c, "LOTS", 6.8f, NAVY_2, 1, NAVY_LINE, TX, true), lp(c, 34, 24));
        TextView minus = chip(c, "\u2212", 11f, NAVY_2, 1, NAVY_LINE, TX, true);
        minus.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onTradeStepLots(-1);
            }
        });
        lotsRow.addView(minus, lpLeft(c, 24, 24, 3));
        lotsRow.addView(valueField(svc, ui, "lots"), weight(c, 1f, 24, 3, 0));
        TextView plus = chip(c, "+", 11f, NAVY_2, 1, NAVY_LINE, TX, true);
        plus.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onTradeStepLots(1);
            }
        });
        lotsRow.addView(plus, lpLeft(c, 24, 24, 3));
        pod.addView(lotsRow, lpTop(c, 176, 24, 3));

        // TAKE PROFIT row: label 62, value flex, clear 22
        pod.addView(priceRow(svc, ui, "tp", "TAKE PROFIT"), lpTop(c, 176, 24, 3));
        // STOP LOSS row
        pod.addView(priceRow(svc, ui, "sl", "STOP LOSS"), lpTop(c, 176, 24, 3));

        // math line (no background), error in rose
        String side = "BUY";
        TradePanel.WatchRow r = ui.row;
        Double bid = r == null ? null : r.bid;
        Double ask = r == null ? null : r.ask;
        String err = TradePanel.fieldError(side, ui.lots, type, ui.price, ui.sl, ui.tp, bid, ask);
        String text;
        int col;
        if (err != null) {
            text = err;
            col = RED_TX;
        } else {
            text = TradePanel.mathLine(side, type, ui.price, ui.sl, ui.tp, bid, ask, r == null ? 1.0 : r.pip);
            col = TX_DIM;
        }
        TextView math = AiDeskOverlay.tv(c, text, 6.5f, col, false);
        math.setSingleLine(true);
        math.setEllipsize(TextUtils.TruncateAt.END);
        pod.addView(math, lpTop(c, 176, 14, 3));
        return pod;
    }

    private static TextView valueField(final AiDeskService svc, Ui ui, final String field) {
        Context c = svc;
        boolean focused = activeBorder(ui, field);
        boolean isPrice = !"lots".equals(field);
        String raw = "lots".equals(field) ? ui.lots : ("price".equals(field) ? ui.price : ("sl".equals(field) ? ui.sl : ui.tp));
        if (raw == null) raw = "";
        boolean empty = raw.trim().length() == 0;
        String shown = raw;
        if (isPrice && empty) shown = "price".equals(field) ? "\u2014" : "OFF";
        if (focused) shown = shown + "|";
        TextView t = AiDeskOverlay.tv(c, shown, (isPrice && empty) ? 7.2f : 8.2f, (isPrice && empty) ? TX_DIM : Color.WHITE, true);
        t.setGravity(Gravity.CENTER);
        t.setSingleLine(true);
        t.setEllipsize(TextUtils.TruncateAt.END);
        t.setBackground(AiDeskOverlay.box(NAVY, 6f, focused ? 2f : 1f, focused ? PURPLE : NAVY_LINE, c));
        t.setPadding(dp(c, 3), 0, dp(c, 3), 0);
        t.setContentDescription(field + " field");
        t.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onTradeField(field);
            }
        });
        return t;
    }

    private static View priceRow(final AiDeskService svc, Ui ui, final String field, String label) {
        Context c = svc;
        LinearLayout r = row(c);
        r.addView(chip(c, label, 6.4f, NAVY_2, 1, NAVY_LINE, TX, true), lp(c, 62, 24));
        r.addView(valueField(svc, ui, field), weight(c, 1f, 24, 3, 0));
        TextView clear = chip(c, "\u00d7", 10f, NAVY_2, 1, NAVY_LINE, TX, true);
        clear.setContentDescription("Clear " + field);
        clear.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onTradeClearField(field);
            }
        });
        r.addView(clear, lpLeft(c, 22, 24, 3));
        return r;
    }

    // ---------- compact keypad (only while a field is focused) ----------

    private static View buildKeypad(final AiDeskService svc, Ui ui) {
        Context c = svc;
        LinearLayout pad = col(c);
        pad.setBackgroundColor(Color.TRANSPARENT);
        pad.setLayoutParams(rootLp(c, 176));
        String[][] keys = { { "1", "2", "3" }, { "4", "5", "6" }, { "7", "8", "9" }, { ".", "0", "DEL" } };
        for (int r = 0; r < keys.length; r++) {
            LinearLayout row = row(c);
            for (int k = 0; k < 3; k++) {
                final String key = keys[r][k];
                TextView b = chip(c, key, "DEL".equals(key) ? 7.2f : 9f, "DEL".equals(key) ? 0xFF263C63 : NAVY_2, 1, NAVY_LINE, TX, true);
                b.setContentDescription("Key " + key);
                b.setOnClickListener(new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        svc.onTradeKey(key);
                    }
                });
                if (k == 0) row.addView(b, weight(c, 1f, 24, 0, 0));
                else row.addView(b, weight(c, 1f, 24, 3, 0));
            }
            pad.addView(row, lpTop(c, 176, 24, r == 0 ? 0 : 3));
        }
        TextView done = chip(c, "DONE", 8.2f, PURPLE, 0, 0, Color.WHITE, true);
        done.setContentDescription("Done typing");
        done.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onTradeDone();
            }
        });
        pad.addView(done, lpTop(c, 176, 24, 3));
        return pad;
    }

    // ---------- pair picker (compact, 176 dp, 5 rows visible, scroll) ----------

    private static View buildPair(final AiDeskService svc, Ui ui) {
        Context c = svc;
        LinearLayout root = col(c);
        root.setBackgroundColor(Color.TRANSPARENT);
        root.setLayoutParams(rootLp(c, 176));

        LinearLayout head = row(c);
        TextView title = chip(c, "WATCH LIST", 7f, NAVY_2, 1, NAVY_LINE, TX, true);
        title.setGravity(Gravity.CENTER_VERTICAL);
        title.setPadding(dp(c, 6), 0, dp(c, 4), 0);
        head.addView(title, weight(c, 1f, 20, 0, 0));
        TextView close = chip(c, "\u00d7", 10.5f, NAVY_2, 1, NAVY_LINE, TX, true);
        close.setContentDescription("Close pair list");
        close.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onTradePairClose();
            }
        });
        head.addView(close, lpLeft(c, 20, 20, 3));
        root.addView(head, lp(c, 176, 20));

        ScrollView scroll = new ScrollView(c);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setBackgroundColor(Color.TRANSPARENT);
        scroll.setLayoutParams(lpTop(c, 176, 162, 3));
        LinearLayout list = col(c);
        list.setBackgroundColor(Color.TRANSPARENT);
        int count = ui.view == null ? 0 : ui.view.watch.size();
        String cur = ui.row == null ? "" : ui.row.e8;
        for (int i = 0; i < count; i++) {
            final TradePanel.WatchRow w = ui.view.watch.get(i);
            boolean sel = w.e8.equals(cur);
            LinearLayout item = col(c);
            item.setBackground(AiDeskOverlay.box(sel ? 0xFF203656 : NAVY, 6f, sel ? 1.5f : 1f, sel ? PURPLE : NAVY_LINE, c));
            item.setPadding(dp(c, 6), dp(c, 3), dp(c, 6), dp(c, 2));
            item.setClickable(true);
            item.setContentDescription("Select " + w.name);
            item.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradePair(w.e8);
                }
            });
            LinearLayout l1 = row(c);
            TextView sym = AiDeskOverlay.tv(c, w.name, 8.6f, TX, true);
            sym.setSingleLine(true);
            sym.setEllipsize(TextUtils.TruncateAt.END);
            l1.addView(sym, weight(c, 1f, -1, 0, 0));
            String stTxt;
            int stCol;
            if (w.marketOpen == null) {
                stTxt = "\u2014";
                stCol = TX_DIM;
            } else if (w.marketOpen.booleanValue()) {
                stTxt = "OPEN";
                stCol = GREEN_TX;
            } else {
                stTxt = "CLOSED";
                stCol = AMBER_TX;
            }
            l1.addView(AiDeskOverlay.tv(c, stTxt, 6.4f, stCol, true), lpLeft(c, LinearLayout.LayoutParams.WRAP_CONTENT, -1, 4));
            item.addView(l1, lp(c, 164, 13));
            String q;
            if (w.live && w.bid != null && w.ask != null) q = TradePanel.fmtPrice(w.bid, w.prec) + " / " + TradePanel.fmtPrice(w.ask, w.prec);
            else q = "\u2014";
            TextView line2 = AiDeskOverlay.tv(c, q, 7f, TX_DIM, false);
            line2.setSingleLine(true);
            line2.setEllipsize(TextUtils.TruncateAt.END);
            item.addView(line2, lp(c, 164, 10));
            LinearLayout.LayoutParams ilp = lp(c, 176, 30);
            if (i > 0) ilp.topMargin = dp(c, 3);
            list.addView(item, ilp);
        }
        scroll.addView(list);
        final int want = Math.max(0, ui.scrollY);
        final boolean[] ready = { false };
        scroll.setOnScrollChangeListener(new View.OnScrollChangeListener() {
            @Override
            public void onScrollChange(View v, int sx, int sy, int ox, int oy) {
                if (ready[0]) svc.onTradePairScroll(sy);
            }
        });
        scroll.post(new Runnable() {
            @Override
            public void run() {
                scroll.scrollTo(0, want);
                ready[0] = true;
            }
        });
        root.addView(scroll);
        return root;
    }

    // ---------- arm confirm (190 dp) ----------

    private static View buildArm(final AiDeskService svc, Ui ui) {
        Context c = svc;
        LinearLayout box = col(c);
        box.setBackground(AiDeskOverlay.box(NAVY, 10f, 1f, NAVY_LINE, c));
        box.setPadding(dp(c, 8), dp(c, 8), dp(c, 8), dp(c, 8));
        box.setLayoutParams(rootLp(c, 190));
        String acct = ui.view != null && ui.view.account != null && ui.view.account.name != null && ui.view.account.name.length() > 0 ? ui.view.account.name : "the SIM account";
        TextView q = AiDeskOverlay.tv(c, "Turn trading ON for " + acct + " (demo)?", 8f, TX, true);
        q.setMaxLines(2);
        q.setEllipsize(TextUtils.TruncateAt.END);
        box.addView(q, lp(c, 174, -1));
        LinearLayout btns = row(c);
        TextView cancel = chip(c, "CANCEL", 7.5f, NAVY_2, 1, NAVY_LINE, TX, true);
        TextView on = chip(c, "TURN ON", 7.5f, GREEN, 0, 0, Color.WHITE, true);
        if (ui.armBusy) {
            cancel.setAlpha(0.5f);
            on.setAlpha(0.5f);
        } else {
            cancel.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeArm(false);
                }
            });
            on.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeArm(true);
                }
            });
        }
        btns.addView(cancel, weight(c, 1f, 24, 0, 0));
        btns.addView(on, weight(c, 1f, 24, 3, 0));
        box.addView(btns, lpTop(c, 174, 24, 7));
        return box;
    }

    // ---------- confirm / sending sheet (196 dp) ----------

    private static View buildConfirm(final AiDeskService svc, Ui ui) {
        Context c = svc;
        TradePanel.Confirm cf = ui.confirm;
        if (cf == null) return buildLoading(svc, ui);
        boolean sending = TradePanel.SCREEN_SENDING.equals(ui.screen);
        LinearLayout box = col(c);
        box.setBackground(AiDeskOverlay.box(NAVY, 10f, 1f, NAVY_LINE, c));
        box.setPadding(dp(c, 8), dp(c, 8), dp(c, 8), dp(c, 8));
        box.setLayoutParams(rootLp(c, 196));

        LinearLayout head = row(c);
        head.addView(AiDeskOverlay.tv(c, "CONFIRM ORDER", 8.4f, TX, true), weight(c, 1f, -1, 0, 0));
        TextView x = chip(c, "\u00d7", 10f, NAVY_2, 1, NAVY_LINE, TX, true);
        x.setContentDescription("Cancel order");
        if (sending) {
            x.setAlpha(0.4f);
        } else {
            x.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeCancel();
                }
            });
        }
        head.addView(x, lp(c, 18, 18));
        box.addView(head, lp(c, 180, 20));

        // side badge + lots + pair
        LinearLayout first = row(c);
        TextView badge = chip(c, cf.side, 6.8f, "SELL".equals(cf.side) ? RED : GREEN, 0, 0, Color.WHITE, true);
        first.addView(badge, lp(c, 34, 16));
        TextView sym = AiDeskOverlay.tv(c, cf.lotsText + " " + cf.symbol, 9.6f, Color.WHITE, true);
        sym.setSingleLine(true);
        sym.setEllipsize(TextUtils.TruncateAt.END);
        first.addView(sym, weight(c, 1f, -1, 5, 0));
        box.addView(first, lpTop(c, 180, 18, 4));

        box.addView(cfRow(c, "Account", cf.accountName + " (demo)", TX), lpTop(c, 180, 15, 5));
        box.addView(cfRow(c, "Type", TradePanel.confirmTypeLine(cf), TX), lp(c, 180, 15));
        box.addView(cfRow(c, "Quote", TradePanel.quoteLine(cf), TX), lp(c, 180, 15));
        box.addView(cfRow(c, "Stop", TradePanel.stopLine(cf), TX), lp(c, 180, 15));
        box.addView(cfRow(c, "Target", TradePanel.targetLine(cf), TX), lp(c, 180, 15));
        String rr = TradePanel.rrLine(cf);
        if (rr.length() > 0) box.addView(cfRow(c, "R:R", rr, TX), lp(c, 180, 15));

        TextView warn = AiDeskOverlay.tv(c, "This sends a real order to your E8 SIM account.", 6.9f, AMBER_TX, false);
        warn.setMaxLines(2);
        box.addView(warn, lpTop(c, 180, -1, 5));

        if (sending) {
            TextView snd = AiDeskOverlay.tv(c, "SENDING ORDER...", 8f, AMBER_TX, true);
            snd.setGravity(Gravity.CENTER);
            box.addView(snd, lpTop(c, 180, 26, 7));
        } else {
            LinearLayout btns = row(c);
            TextView cancel = chip(c, "CANCEL", 7.5f, NAVY_2, 1, NAVY_LINE, TX, true);
            cancel.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeCancel();
                }
            });
            TextView confirm = chip(c, TradePanel.confirmLabel(cf), 7.5f, "SELL".equals(cf.side) ? RED : GREEN, 0, 0, Color.WHITE, true);
            confirm.setContentDescription("Confirm order");
            confirm.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeConfirm();
                }
            });
            btns.addView(cancel, weight(c, 1f, 26, 0, 0));
            btns.addView(confirm, weight(c, 1.45f, 26, 3, 0));
            box.addView(btns, lpTop(c, 180, 26, 7));
        }
        return box;
    }

    private static View cfRow(Context c, String label, String value, int valCol) {
        LinearLayout r = row(c);
        TextView l = AiDeskOverlay.tv(c, label, 6.8f, TX_DIM, false);
        r.addView(l, lp(c, 40, -1));
        TextView v = AiDeskOverlay.tv(c, value, 7.2f, valCol, false);
        v.setSingleLine(true);
        v.setEllipsize(TextUtils.TruncateAt.END);
        r.addView(v, weight(c, 1f, -1, 0, 0));
        return r;
    }

    // ---------- ORDERS pod (196 dp): working orders with CANCEL ----------

    private static int listHeightDp(int rows) {
        int n = Math.min(Math.max(rows, 1), 4);
        return n * ITEM_H + (n - 1) * 3;
    }

    private static View buildOrders(final AiDeskService svc, Ui ui) {
        Context c = svc;
        LinearLayout root = col(c);
        root.setBackgroundColor(Color.TRANSPARENT);
        root.setLayoutParams(rootLp(c, 196));
        root.addView(listHeader(c, "ORDERS", "Close orders", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onTradeListBack();
            }
        }), lp(c, 196, 20));

        if (ui.reason != null && ui.reason.length() > 0) root.addView(reasonStrip(c, ui.reason), lpTop(c, 196, -1, 3));

        List<TradePanel.WorkingOrder> list = ui.view == null ? new ArrayList<TradePanel.WorkingOrder>() : ui.view.orders;
        if (list.isEmpty()) {
            TextView empty = AiDeskOverlay.tv(c, "No working orders.", 8.2f, TX, true);
            root.addView(empty, lpTop(c, 196, -1, 6));
            TextView hint = AiDeskOverlay.tv(c, "Limit, stop, stop-loss and take-profit orders show here.", 6.8f, TX_DIM, false);
            hint.setMaxLines(2);
            hint.setLineSpacing(dp(c, 1), 1f);
            root.addView(hint, lpTop(c, 196, -1, 3));
        } else {
            if (ui.view != null && ui.view.workingErr != null && ui.view.workingErr.length() > 0) {
                root.addView(AiDeskOverlay.tv(c, "Could not refresh orders.", 6.6f, AMBER_TX, false), lpTop(c, 196, -1, 3));
            }
            ScrollView scroll = new ScrollView(c);
            scroll.setVerticalScrollBarEnabled(false);
            scroll.setBackgroundColor(Color.TRANSPARENT);
            scroll.setLayoutParams(lpTop(c, 196, listHeightDp(list.size()), 3));
            LinearLayout rows = col(c);
            rows.setBackgroundColor(Color.TRANSPARENT);
            for (int i = 0; i < list.size(); i++) {
                final TradePanel.WorkingOrder o = list.get(i);
                int prec = precFor(ui, o.symbol);
                LinearLayout item = col(c);
                item.setBackground(AiDeskOverlay.box(NAVY, 6f, 1f, NAVY_LINE, c));
                item.setPadding(dp(c, 5), dp(c, 3), dp(c, 5), dp(c, 3));
                LinearLayout l1 = row(c);
                TextView t1 = AiDeskOverlay.tv(c, TradePanel.orderLine1(o), 8f, TX, true);
                t1.setSingleLine(true);
                t1.setEllipsize(TextUtils.TruncateAt.END);
                l1.addView(t1, weight(c, 1f, -1, 0, 0));
                boolean isPending = "PENDING".equalsIgnoreCase(o.status);
                String st = o.status == null || o.status.length() == 0 ? "\u2014" : o.status.toUpperCase(Locale.US);
                TextView stv = chip(c, st, 5.6f, isPending ? STRIP_BG : NAVY_2, 1, isPending ? STRIP_LINE : NAVY_LINE, isPending ? AMBER_TX : TX_DIM, true);
                stv.setPadding(dp(c, 3), 0, dp(c, 3), 0);
                stv.setContentDescription("Status " + st);
                LinearLayout.LayoutParams stlp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(c, 13));
                stlp.leftMargin = dp(c, 3);
                l1.addView(stv, stlp);
                item.addView(l1, lp(c, 186, 13));
                LinearLayout l2 = row(c);
                TextView t2 = AiDeskOverlay.tv(c, TradePanel.orderLine2(o, prec), 6.8f, TX_DIM, false);
                t2.setSingleLine(true);
                t2.setEllipsize(TextUtils.TruncateAt.END);
                l2.addView(t2, weight(c, 1f, -1, 0, 0));
                TextView cancel = chip(c, "CANCEL", 6.4f, RED, 0, 0, Color.WHITE, true);
                cancel.setContentDescription("Cancel order");
                cancel.setOnClickListener(new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        svc.onTradeCancelOrder(o.id);
                    }
                });
                l2.addView(cancel, lpLeft(c, 44, 18, 3));
                item.addView(l2, lpTop(c, 186, 18, 2));
                LinearLayout.LayoutParams ilp = lp(c, 196, -1);
                if (i > 0) ilp.topMargin = dp(c, 3);
                rows.addView(item, ilp);
            }
            scroll.addView(rows);
            root.addView(scroll);
        }
        TextView foot = AiDeskOverlay.tv(c, TradePanel.roomLine(ui.view), 4.9f, TX_DIM, false);
        foot.setSingleLine(true);
        foot.setEllipsize(TextUtils.TruncateAt.END);
        root.addView(foot, lpTop(c, 196, 12, 4));
        return root;
    }

    // ---------- POSITIONS pod (196 dp): open positions with CLOSE / CLOSE ALL ----------

    private static View buildPositions(final AiDeskService svc, Ui ui) {
        Context c = svc;
        LinearLayout root = col(c);
        root.setBackgroundColor(Color.TRANSPARENT);
        root.setLayoutParams(rootLp(c, 196));
        root.addView(listHeader(c, "POSITIONS", "Close positions", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onTradeListBack();
            }
        }), lp(c, 196, 20));

        if (ui.reason != null && ui.reason.length() > 0) root.addView(reasonStrip(c, ui.reason), lpTop(c, 196, -1, 3));

        List<TradePanel.PositionRow> list = ui.view == null ? new ArrayList<TradePanel.PositionRow>() : ui.view.positions;
        if (list.isEmpty()) {
            TextView empty = AiDeskOverlay.tv(c, "No open positions.", 8.2f, TX, true);
            root.addView(empty, lpTop(c, 196, -1, 6));
            TextView hint = AiDeskOverlay.tv(c, "Positions open on your E8 SIM account show here.", 6.8f, TX_DIM, false);
            hint.setMaxLines(2);
            root.addView(hint, lpTop(c, 196, -1, 3));
        } else {
            if (ui.view != null && ui.view.positionsErr != null && ui.view.positionsErr.length() > 0) {
                root.addView(AiDeskOverlay.tv(c, "Could not refresh positions.", 6.6f, AMBER_TX, false), lpTop(c, 196, -1, 3));
            }
            ScrollView scroll = new ScrollView(c);
            scroll.setVerticalScrollBarEnabled(false);
            scroll.setBackgroundColor(Color.TRANSPARENT);
            scroll.setLayoutParams(lpTop(c, 196, listHeightDp(list.size()), 3));
            LinearLayout rows = col(c);
            rows.setBackgroundColor(Color.TRANSPARENT);
            for (int i = 0; i < list.size(); i++) {
                final TradePanel.PositionRow p = list.get(i);
                int prec = precFor(ui, p.symbol);
                LinearLayout item = col(c);
                item.setBackground(AiDeskOverlay.box(NAVY, 6f, 1f, NAVY_LINE, c));
                item.setPadding(dp(c, 5), dp(c, 3), dp(c, 5), dp(c, 3));
                LinearLayout l1 = row(c);
                TextView t1 = AiDeskOverlay.tv(c, TradePanel.positionLine1(p), 8.2f, TX, true);
                t1.setSingleLine(true);
                t1.setEllipsize(TextUtils.TruncateAt.END);
                l1.addView(t1, weight(c, 1f, -1, 0, 0));
                String tone = TradePanel.pnlTone(p.pnl);
                int pnlCol = "green".equals(tone) ? GREEN_TX : ("red".equals(tone) ? RED_TX : TX_DIM);
                TextView pv = AiDeskOverlay.tv(c, TradePanel.pnlText(p.pnl), 8f, pnlCol, true);
                pv.setSingleLine(true);
                l1.addView(pv, lpLeft(c, LinearLayout.LayoutParams.WRAP_CONTENT, -1, 3));
                item.addView(l1, lp(c, 186, 14));
                LinearLayout l2 = row(c);
                TextView t2 = AiDeskOverlay.tv(c, TradePanel.positionLine2(p, prec), 6.6f, TX_DIM, false);
                t2.setSingleLine(true);
                t2.setEllipsize(TextUtils.TruncateAt.END);
                l2.addView(t2, weight(c, 1f, -1, 0, 0));
                TextView close = chip(c, "CLOSE", 6.4f, RED, 0, 0, Color.WHITE, true);
                close.setContentDescription("Close position " + p.symbol);
                close.setOnClickListener(new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        svc.onTradeClosePosition(p.symbol);
                    }
                });
                l2.addView(close, lpLeft(c, 44, 18, 3));
                item.addView(l2, lpTop(c, 186, 18, 1));
                LinearLayout.LayoutParams ilp = lp(c, 196, -1);
                if (i > 0) ilp.topMargin = dp(c, 3);
                rows.addView(item, ilp);
            }
            scroll.addView(rows);
            root.addView(scroll);

            TextView all = chip(c, "CLOSE ALL", 7.4f, RED, 0, 0, Color.WHITE, true);
            all.setContentDescription("Close all positions");
            all.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeCloseAll();
                }
            });
            root.addView(all, lpTop(c, 196, 24, 3));
        }
        TextView foot = AiDeskOverlay.tv(c, TradePanel.roomLine(ui.view), 4.9f, TX_DIM, false);
        foot.setSingleLine(true);
        foot.setEllipsize(TextUtils.TruncateAt.END);
        root.addView(foot, lpTop(c, 196, 12, 4));
        return root;
    }

    // ---------- action confirm / sending sheet (196 dp) ----------

    private static View buildActionConfirm(final AiDeskService svc, Ui ui) {
        Context c = svc;
        final TradePanel.ActionConfirm ac = ui.actionConfirm;
        if (ac == null) return buildLoading(svc, ui);
        boolean sending = TradePanel.SCREEN_ACTION_SENDING.equals(ui.screen);
        LinearLayout box = col(c);
        box.setBackground(AiDeskOverlay.box(NAVY, 10f, 1f, NAVY_LINE, c));
        box.setPadding(dp(c, 8), dp(c, 8), dp(c, 8), dp(c, 8));
        box.setLayoutParams(rootLp(c, 196));

        LinearLayout head = row(c);
        head.addView(AiDeskOverlay.tv(c, TradePanel.actionConfirmTitle(ac.kind), 8.6f, TX, true), weight(c, 1f, -1, 0, 0));
        TextView x = chip(c, "\u00d7", 10f, NAVY_2, 1, NAVY_LINE, TX, true);
        x.setContentDescription("Keep");
        if (sending) {
            x.setAlpha(0.4f);
        } else {
            x.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeActionAbort();
                }
            });
        }
        head.addView(x, lp(c, 18, 18));
        box.addView(head, lp(c, 180, 20));

        List<String> lines = TradePanel.actionConfirmLines(ac);
        for (int i = 0; i < lines.size(); i++) {
            String line = lines.get(i);
            boolean first = i == 0;
            boolean acct = line.startsWith("Account");
            boolean warn = line.startsWith("This ");
            float sp = first ? 8.8f : 7.2f;
            int colr = first ? Color.WHITE : (acct ? TX_DIM : (warn ? AMBER_TX : TX));
            TextView t = AiDeskOverlay.tv(c, line, sp, colr, first);
            t.setLineSpacing(dp(c, 1.5f), 1f);
            t.setMaxLines(first ? 2 : 3);
            if (first) t.setEllipsize(TextUtils.TruncateAt.END);
            box.addView(t, lpTop(c, 180, -1, first ? 4 : 4));
        }

        if (sending) {
            TextView snd = AiDeskOverlay.tv(c, "SENDING...", 8f, AMBER_TX, true);
            snd.setGravity(Gravity.CENTER);
            box.addView(snd, lpTop(c, 180, 26, 7));
        } else {
            LinearLayout btns = row(c);
            TextView keep = chip(c, "KEEP", 7.5f, NAVY_2, 1, NAVY_LINE, TX, true);
            keep.setContentDescription("Keep");
            keep.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeActionAbort();
                }
            });
            TextView go = chip(c, TradePanel.actionConfirmButton(ac.kind), 7.5f, RED, 0, 0, Color.WHITE, true);
            go.setContentDescription(TradePanel.actionConfirmButton(ac.kind));
            go.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeActionConfirm();
                }
            });
            btns.addView(keep, weight(c, 1f, 26, 0, 0));
            btns.addView(go, weight(c, 1.6f, 26, 3, 0));
            box.addView(btns, lpTop(c, 180, 26, 7));
        }
        return box;
    }

    // ---------- action result sheet (196 dp) ----------

    private static View buildActionResult(final AiDeskService svc, Ui ui) {
        Context c = svc;
        TradePanel.TradeAction a = ui.action;
        if (a == null) return buildLoading(svc, ui);
        String status = a.status;
        boolean unknown = !TradePanel.isActionFinal(status);
        String tone = TradePanel.actionTone(a.kind, status);
        int toneCol = "green".equals(tone) ? GREEN_TX : ("blue".equals(tone) ? BLUE_TX : ("red".equals(tone) ? RED_TX : AMBER_TX));
        LinearLayout box = col(c);
        box.setBackground(AiDeskOverlay.box(NAVY, 10f, 1f, NAVY_LINE, c));
        box.setPadding(dp(c, 8), dp(c, 8), dp(c, 8), dp(c, 8));
        box.setLayoutParams(rootLp(c, 196));

        String title = TradePanel.actionTitle(a.kind, status);
        if (TradePanel.AST_DONE.equals(status) && !TradePanel.ACT_CANCEL.equals(a.kind)) title = "\u2713 " + title;
        TextView h = AiDeskOverlay.tv(c, title, 9f, toneCol, true);
        h.setSingleLine(true);
        box.addView(h, lp(c, 180, 20));

        List<String> lines = TradePanel.actionLines(a, ui.resultExtra);
        for (int i = 0; i < lines.size(); i++) {
            String line = lines.get(i);
            boolean first = i == 0;
            boolean headline = first && !unknown;
            float sp = headline ? (line.length() > 28 ? 8.2f : 9.2f) : (unknown && first ? 7.8f : 7.4f);
            int colr = headline ? Color.WHITE : TX;
            TextView t = AiDeskOverlay.tv(c, line, sp, colr, headline);
            t.setLineSpacing(dp(c, 1.5f), 1f);
            t.setMaxLines(headline ? 1 : 6);
            if (headline) t.setEllipsize(TextUtils.TruncateAt.END);
            box.addView(t, lpTop(c, 180, -1, 3));
        }

        if (unknown) {
            LinearLayout btns = row(c);
            TextView check = chip(c, ui.checking ? "CHECKING..." : "CHECK ORDER", 7.5f, BLUE, 0, 0, Color.WHITE, true);
            check.setContentDescription("Check order status");
            if (ui.checking) check.setAlpha(0.5f);
            else check.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeActionReconcile();
                }
            });
            TextView done = chip(c, "DONE", 7.5f, NAVY_2, 1, NAVY_LINE, TX, true);
            if (!ui.checking) done.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeActionDone();
                }
            });
            btns.addView(check, weight(c, 1.5f, 26, 0, 0));
            btns.addView(done, weight(c, 1f, 26, 3, 0));
            box.addView(btns, lpTop(c, 180, 26, 8));
        } else {
            TextView done = chip(c, "DONE", 8f, PURPLE, 0, 0, Color.WHITE, true);
            done.setContentDescription("Close result");
            done.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeActionDone();
                }
            });
            box.addView(done, lpTop(c, 180, 26, 8));
        }
        return box;
    }

    // ---------- order result sheet (196 dp) ----------

    private static View buildResult(final AiDeskService svc, Ui ui) {
        Context c = svc;
        TradePanel.Attempt a = ui.result;
        if (a == null) return buildLoading(svc, ui);
        String status = a.status;
        boolean unknown = !TradePanel.isFinal(status);
        int prec = precFor(ui, a.symbol);
        String tone = TradePanel.resultTone(status);
        int toneCol = "green".equals(tone) ? GREEN_TX : ("blue".equals(tone) ? BLUE_TX : ("red".equals(tone) ? RED_TX : AMBER_TX));
        LinearLayout box = col(c);
        box.setBackground(AiDeskOverlay.box(NAVY, 10f, 1f, NAVY_LINE, c));
        box.setPadding(dp(c, 8), dp(c, 8), dp(c, 8), dp(c, 8));
        box.setLayoutParams(rootLp(c, 196));

        String title = TradePanel.resultTitle(status);
        if (TradePanel.ST_FILLED.equals(status)) title = "\u2713 " + title;
        TextView h = AiDeskOverlay.tv(c, title, 9f, toneCol, true);
        h.setSingleLine(true);
        box.addView(h, lp(c, 180, 20));

        List<String> lines = TradePanel.resultLines(a, prec, ui.resultExtra);
        boolean first = true;
        for (int i = 0; i < lines.size(); i++) {
            String line = lines.get(i);
            boolean headline = first && (TradePanel.ST_FILLED.equals(status) || TradePanel.ST_ACCEPTED.equals(status));
            float sp = headline ? (line.length() > 28 ? 8.2f : 9.2f) : (unknown && i == 0 ? 7.8f : 7.4f);
            TextView t = AiDeskOverlay.tv(c, line, sp, headline ? Color.WHITE : TX, headline);
            t.setLineSpacing(dp(c, 1.5f), 1f);
            t.setMaxLines(headline ? 1 : 6);
            if (headline) t.setEllipsize(TextUtils.TruncateAt.END);
            box.addView(t, lpTop(c, 180, -1, 3));
            first = false;
        }

        if (unknown) {
            LinearLayout btns = row(c);
            TextView check = chip(c, ui.checking ? "CHECKING..." : "CHECK ORDER", 7.5f, BLUE, 0, 0, Color.WHITE, true);
            check.setContentDescription("Check order status");
            if (ui.checking) check.setAlpha(0.5f);
            else check.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeReconcile();
                }
            });
            TextView done = chip(c, "DONE", 7.5f, NAVY_2, 1, NAVY_LINE, TX, true);
            if (!ui.checking) done.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeResultDone();
                }
            });
            btns.addView(check, weight(c, 1.5f, 26, 0, 0));
            btns.addView(done, weight(c, 1f, 26, 3, 0));
            box.addView(btns, lpTop(c, 180, 26, 8));
        } else {
            TextView done = chip(c, "DONE", 8f, PURPLE, 0, 0, Color.WHITE, true);
            done.setContentDescription("Close result");
            done.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    svc.onTradeResultDone();
                }
            });
            box.addView(done, lpTop(c, 180, 26, 8));
        }
        return box;
    }
}
