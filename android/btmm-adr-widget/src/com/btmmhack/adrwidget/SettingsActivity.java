package com.btmmhack.adrwidget;

import android.app.Activity;
import android.content.SharedPreferences;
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
 * Settings screen (v3.55, build 2). One mainstream place for the app and AI Desk choices.
 * First choice (A) is the default; a tap saves at once and the AI Desk uses it next time.
 * Screen only; no server setting is stored here. Research UI only. Not financial advice.
 */
public class SettingsActivity extends Activity {
    private static final int COL_BG = 0xFF0B1220;
    private static final int COL_CARD = 0xFF101A2D;
    private static final int COL_CARD_ON = 0xFF152A4A;
    private static final int COL_TEXT = 0xFFE6EDF6;
    private static final int COL_DIM = 0xFF8AA0BD;
    private static final int COL_FAINT = 0xFF6F87A6;
    private static final int COL_LINE = 0xFF1D2B44;
    private static final int COL_ACCENT = 0xFF4DA3FF;
    private static final int COL_ACCENT_LINE = 0xFF2F6DB8;
    private static final int COL_BLUE_BTN = 0xFF17325A;
    private static final int COL_BTN_LINE = 0xFF2B4E82;

    private LinearLayout body;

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

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        Button back = makeButton("\u2039 Back", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(SettingsActivity.this);
                finish();
            }
        });
        bar.addView(back);
        TextView title = text("Settings", 20, COL_TEXT, true);
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        tlp.leftMargin = dp(10);
        bar.addView(title, tlp);
        root.addView(bar, wrap());

        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams blp = wrap();
        blp.topMargin = dp(6);
        root.addView(body, blp);
        render();
    }

    private void render() {
        body.removeAllViews();

        body.addView(infoCard("App and AI Desk settings",
                "The first choice (A) is the default. Tap a choice to change how the app works. Changes save at once. The AI Desk uses them the next time you tap a tile."));

        addPair("AI Desk \u00b7 Answer", DeskSettings.K_ANSWERS, DeskSettings.ANS_CARD, DeskSettings.ANS_CARD, DeskSettings.ANS_PAGE,
                DeskSettings.TITLES_ANSWERS, DeskSettings.SUBS_ANSWERS);
        addPair("AI Desk \u00b7 Picture and file question", DeskSettings.K_QUESTION, DeskSettings.Q_CHANGE, DeskSettings.Q_CHANGE, DeskSettings.Q_FIXED,
                DeskSettings.TITLES_QUESTION, DeskSettings.SUBS_QUESTION);
        addPair("AI Desk \u00b7 LIVE voice", DeskSettings.K_LIVE, DeskSettings.LIVE_PHONE, DeskSettings.LIVE_PHONE, DeskSettings.LIVE_GEMINI,
                DeskSettings.TITLES_LIVE, DeskSettings.SUBS_LIVE);
        addPair("App \u00b7 Tap vibration", DeskSettings.K_HAPTIC, "on", "on", "off",
                DeskSettings.TITLES_HAPTIC, DeskSettings.SUBS_HAPTIC);

        body.addView(section("AI Desk \u00b7 Tools"));
        body.addView(infoCard("All six tools are on",
                "In the AI Desk panel: SCREEN sends this screen, CAMERA takes a photo, GALLERY picks a picture, FILE picks a PDF or text/CSV file up to 6 MB, VOICE uses Google speech, LIVE talks back. CHART and ASK stay the same. Pictures and files go to Gemini only and are not saved on the server."));

        TextView foot = text("Research UI only. No orders. Not financial advice.", 11, COL_FAINT, false);
        LinearLayout.LayoutParams flp = wrap();
        flp.topMargin = dp(18);
        foot.setLayoutParams(flp);
        body.addView(foot);
    }

    /** One settings section: title, then choice A (default) and choice B. */
    private void addPair(String sectionTitle, String key, String def, String valA, String valB, String[] titles, String[] subs) {
        body.addView(section(sectionTitle));
        SharedPreferences p = Api.prefs(this);
        String raw = p.getString(key, def);
        String cur;
        if (DeskSettings.K_ANSWERS.equals(key)) cur = DeskSettings.answers(raw);
        else if (DeskSettings.K_QUESTION.equals(key)) cur = DeskSettings.question(raw);
        else if (DeskSettings.K_LIVE.equals(key)) cur = DeskSettings.live(raw);
        else if (DeskSettings.K_HAPTIC.equals(key)) cur = DeskSettings.haptic(raw) ? "on" : "off";
        else cur = raw;
        String[] values = { valA, valB };
        String[] letters = { "A", "B" };
        for (int i = 0; i < 2; i++) {
            final String k = key;
            final String value = values[i];
            body.addView(option(letters[i], titles[i], subs[i], value.equals(cur), new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    saveChoice(k, value);
                }
            }));
        }
    }

    private void saveChoice(String key, String value) {
        SharedPreferences.Editor e = Api.prefs(this).edit();
        e.putString(key, value);
        e.apply();
        Haptic.tick(this);
        render();
    }

    /** One selectable choice row: A / B badge, title, short note, selected ring + ON pill. */
    private View option(String letter, String title, String sub, boolean selected, View.OnClickListener click) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(12));
        bg.setColor(selected ? COL_CARD_ON : COL_CARD);
        bg.setStroke(dp(selected ? 2 : 1), selected ? COL_ACCENT_LINE : COL_LINE);
        row.setBackground(bg);
        int pad = dp(11);
        row.setPadding(pad, pad, dp(10), pad);
        LinearLayout.LayoutParams rlp = wrap();
        rlp.topMargin = dp(7);
        row.setLayoutParams(rlp);
        row.setClickable(true);
        row.setContentDescription((selected ? "Selected: " : "Option ") + title);
        row.setOnClickListener(click);

        TextView badge = text(letter, 13, selected ? 0xFF0B1220 : COL_TEXT, true);
        badge.setGravity(Gravity.CENTER);
        GradientDrawable bb = new GradientDrawable();
        bb.setCornerRadius(dp(18));
        bb.setColor(selected ? COL_ACCENT : COL_BLUE_BTN);
        if (!selected) bb.setStroke(dp(1), COL_BTN_LINE);
        badge.setBackground(bb);
        row.addView(badge, new LinearLayout.LayoutParams(dp(36), dp(36)));

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        clp.leftMargin = dp(11);
        row.addView(col, clp);
        col.addView(text(title, 14.5f, COL_TEXT, true));
        TextView sn = text(sub, 12, COL_DIM, false);
        sn.setLineSpacing(0f, 1.15f);
        LinearLayout.LayoutParams slp = wrap();
        slp.topMargin = dp(3);
        col.addView(sn, slp);

        if (selected) {
            TextView on = text("ON", 10, 0xFF0B1220, true);
            on.setGravity(Gravity.CENTER);
            GradientDrawable ob = new GradientDrawable();
            ob.setCornerRadius(dp(8));
            ob.setColor(COL_ACCENT);
            on.setBackground(ob);
            LinearLayout.LayoutParams olp = new LinearLayout.LayoutParams(dp(34), dp(22));
            olp.leftMargin = dp(6);
            row.addView(on, olp);
        }
        return row;
    }

    private View infoCard(String title, String note) {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(12));
        bg.setColor(COL_CARD);
        bg.setStroke(dp(1), COL_LINE);
        c.setBackground(bg);
        int pad = dp(12);
        c.setPadding(pad, pad, pad, pad);
        LinearLayout.LayoutParams lp = wrap();
        lp.topMargin = dp(12);
        c.setLayoutParams(lp);
        c.addView(text(title, 15, COL_TEXT, true));
        TextView n = text(note, 12.5f, COL_DIM, false);
        n.setLineSpacing(0f, 1.2f);
        LinearLayout.LayoutParams nlp = wrap();
        nlp.topMargin = dp(4);
        c.addView(n, nlp);
        return c;
    }

    private TextView section(String s) {
        TextView t = text(s, 12, COL_DIM, true);
        t.setAllCaps(true);
        t.setLetterSpacing(0.06f);
        LinearLayout.LayoutParams lp = wrap();
        lp.topMargin = dp(18);
        t.setLayoutParams(lp);
        return t;
    }

    private TextView text(String s, float sp, int color, boolean bold) {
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

    private Button makeButton(String label, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(13);
        b.setTextColor(COL_TEXT);
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(10));
        g.setColor(COL_BLUE_BTN);
        g.setStroke(dp(1), COL_BTN_LINE);
        b.setBackground(g);
        b.setOnClickListener(l);
        return b;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
