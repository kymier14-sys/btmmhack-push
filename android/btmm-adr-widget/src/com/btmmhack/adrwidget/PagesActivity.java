package com.btmmhack.adrwidget;

import android.app.Activity;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/**
 * Pages screen (v3.54, TODO item 12): one native screen inside this app that lists all 10
 * web pages of the phone server. 6 trade setup steps in order (1 News Releases, 2 Asia
 * Report, 3 High Low Alerts, 4 Peak Formations, 5 MM Cycle Guide, 6 Trade Plan) and 4 extra
 * tools (Box Sweeps, AI Desk, Portfolio, Trade Manager). Tap a row to open that page in the
 * app's private tabs folder (PrivateTabsActivity), not in Chrome. Top right button opens
 * the folder list. App screen only; server unchanged. Research pages only. Not financial
 * advice.
 */
public class PagesActivity extends Activity {
    private static final int COL_BG = 0xFF0B1220;
    private static final int COL_CARD = 0xFF101A2D;
    private static final int COL_TEXT = 0xFFE6EDF6;
    private static final int COL_DIM = 0xFF8AA0BD;
    private static final int COL_FAINT = 0xFF6F87A6;
    private static final int COL_LINE = 0xFF1D2B44;
    private static final int COL_BLUE_BTN = 0xFF17325A;
    private static final int COL_BTN_LINE = 0xFF2B4E82;

    private Button tabsBtn;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(COL_BG);
        scroll.setFillViewport(true);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        root.setPadding(p, dp(12), p, dp(28));
        scroll.addView(root);
        setContentView(scroll);

        // Top bar: Back, title, private tabs folder count.
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        Button back = makeButton("\u2039 Back", COL_BLUE_BTN, COL_BTN_LINE, COL_TEXT, 13, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                finish();
            }
        });
        bar.addView(back);
        TextView title = text("Pages", 20, COL_TEXT, true);
        title.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        tlp.leftMargin = dp(6);
        tlp.rightMargin = dp(6);
        bar.addView(title, tlp);
        tabsBtn = makeButton("Tabs \u00b7 0", COL_BLUE_BTN, COL_BTN_LINE, COL_TEXT, 13, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(PagesActivity.this);
                try {
                    PrivateTabsActivity.openFolder(PagesActivity.this);
                } catch (Exception ignored) {
                }
            }
        });
        tabsBtn.setContentDescription("Open the private tabs folder");
        bar.addView(tabsBtn);
        root.addView(bar, wrap());

        // Short note: what this screen is and where the pages open.
        LinearLayout intro = new LinearLayout(this);
        intro.setOrientation(LinearLayout.VERTICAL);
        intro.setBackground(card());
        int ip = dp(12);
        intro.setPadding(ip, ip, ip, ip);
        LinearLayout.LayoutParams ilp = wrap();
        ilp.topMargin = dp(12);
        intro.setLayoutParams(ilp);
        intro.addView(text("All web pages in one place", 15, COL_TEXT, true));
        TextView note = text("Tap a page to open it in the private tabs folder, inside this app. The " + Pages.count() + " pages stay as tabs until you tap Clear all.", 12, COL_DIM, false);
        note.setLineSpacing(0f, 1.2f);
        LinearLayout.LayoutParams nlp = wrap();
        nlp.topMargin = dp(4);
        intro.addView(note, nlp);
        root.addView(intro);

        root.addView(section("Trade setup \u00b7 " + Pages.stepCount() + " steps", 16));
        for (int i = 0; i < Pages.stepCount(); i++) {
            Pages.Item it = Pages.step(i);
            if (it != null) root.addView(pageRow(it));
        }

        root.addView(section("Extra tools", 18));
        for (int i = 0; i < Pages.extraCount(); i++) {
            Pages.Item it = Pages.extra(i);
            if (it != null) root.addView(pageRow(it));
        }

        TextView foot = text("Pages open in the private tabs folder. Links stay in the app. Research pages only. Not financial advice.", 11, COL_FAINT, false);
        foot.setLineSpacing(0f, 1.2f);
        LinearLayout.LayoutParams flp = wrap();
        flp.topMargin = dp(18);
        foot.setLayoutParams(flp);
        root.addView(foot);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (tabsBtn != null) tabsBtn.setText("Tabs \u00b7 " + PrivateTabsActivity.tabCount(this));
    }

    /** One page row: coloured badge, name, one short line, server path, chevron. Tap = open the page. */
    private View pageRow(final Pages.Item it) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackground(card());
        int pad = dp(11);
        row.setPadding(pad, pad, dp(10), pad);
        LinearLayout.LayoutParams rlp = wrap();
        rlp.topMargin = dp(8);
        row.setLayoutParams(rlp);

        TextView badge = text(it.badge, 12, 0xFFFFFFFF, true);
        badge.setGravity(Gravity.CENTER);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(9));
        bg.setColor(it.color);
        badge.setBackground(bg);
        row.addView(badge, new LinearLayout.LayoutParams(dp(36), dp(36)));

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        clp.leftMargin = dp(11);
        row.addView(col, clp);
        col.addView(text(it.name, 15, COL_TEXT, true));
        TextView sub = text(it.sub, 12, COL_DIM, false);
        sub.setLineSpacing(0f, 1.15f);
        sub.setMaxLines(3);
        LinearLayout.LayoutParams slp = wrap();
        slp.topMargin = dp(2);
        col.addView(sub, slp);
        TextView path = text(it.path, 10, COL_FAINT, true);
        LinearLayout.LayoutParams plp = wrap();
        plp.topMargin = dp(3);
        col.addView(path, plp);

        TextView chev = text("\u203a", 22, COL_DIM, false);
        LinearLayout.LayoutParams chlp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        chlp.leftMargin = dp(6);
        row.addView(chev, chlp);

        row.setClickable(true);
        row.setContentDescription((it.isStep() ? "Step " + it.step + ": " : "Extra tool: ") + it.name);
        row.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                String url = Pages.url(Api.BASE, it);
                if (url == null) return;
                Haptic.tick(PagesActivity.this);
                try {
                    PrivateTabsActivity.open(PagesActivity.this, url);
                } catch (Exception ignored) {
                }
            }
        });
        return row;
    }

    private TextView section(String s, int topDp) {
        TextView t = text(s, 12, COL_DIM, true);
        t.setAllCaps(true);
        t.setLetterSpacing(0.06f);
        LinearLayout.LayoutParams lp = wrap();
        lp.topMargin = dp(topDp);
        lp.bottomMargin = dp(1);
        t.setLayoutParams(lp);
        return t;
    }

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private LinearLayout.LayoutParams wrap() {
        return new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    }

    private GradientDrawable card() {
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(12));
        g.setColor(COL_CARD);
        g.setStroke(dp(1), COL_LINE);
        return g;
    }

    private Button makeButton(String label, int bg, int stroke, int textColor, int sp, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(sp);
        b.setTextColor(textColor);
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(10));
        g.setColor(bg);
        if (stroke != 0) g.setStroke(dp(1), stroke);
        b.setBackground(g);
        b.setOnClickListener(l);
        return b;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
