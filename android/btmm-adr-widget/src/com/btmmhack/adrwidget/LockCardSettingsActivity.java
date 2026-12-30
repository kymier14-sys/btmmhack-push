package com.btmmhack.adrwidget;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

/**
 * v3.76: Lock screen card settings. Opened from Overlay widgets > Lock screen
 * card > Customize lock card. A live preview on a dark wallpaper-like box shows
 * the small lock screen card with the saved look at once. Settings: position
 * (9 anchors + X / Y offset), width, text size, corner radius, border, text
 * shadow, background opacity and tone, text color, accent dot color, dim
 * screen behind card, and what the card shows (dot, open trade P/L, tap hint).
 * Every tap saves at once in the app prefs (LockCardStyle lc_* keys). Read only
 * look: no orders, not financial advice.
 */
public class LockCardSettingsActivity extends Activity {
    private static final int COL_BG = 0xFF0B1220;
    private static final int COL_CARD = 0xFF101A2D;
    private static final int COL_TEXT = 0xFFE6EDF6;
    private static final int COL_DIM = 0xFF8AA0BD;
    private static final int COL_LINE = 0xFF1D2B44;
    private static final int COL_ACCENT = 0xFF4DA3FF;
    private static final int COL_BLUE_BTN = 0xFF17325A;
    private static final int COL_BTN_LINE = 0xFF2B4E82;

    private ScrollView scroll;
    private LinearLayout root;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        scroll = new ScrollView(this);
        scroll.setBackgroundColor(COL_BG);
        scroll.setFillViewport(true);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int p = dp(18);
        root.setPadding(p, p, p, dp(28));
        scroll.addView(root);
        setContentView(scroll);
        render();
    }

    @Override
    protected void onResume() {
        super.onResume();
        render();
    }

    private void render() {
        if (root == null) return;
        int keepY = scroll.getScrollY();
        root.removeAllViews();

        // Top bar: Back + title.
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.addView(smallButton("\u2039 Back", COL_BLUE_BTN, COL_BTN_LINE, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(LockCardSettingsActivity.this);
                finish();
            }
        }));
        TextView title = text("Lock screen card", 20, COL_TEXT, true);
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        tlp.leftMargin = dp(10);
        bar.addView(title, tlp);
        root.addView(bar, wrap());

        // Info + status card.
        boolean on = LockCardTest.isOn(this);
        boolean fsi = LockCardTest.fsiAllowed(this);
        boolean notif = LockCardTest.notifEnabled(this);
        int slot = LockCardTest.chartSlot(this);
        String pair = slot >= 0 ? WidgetOverlayService.overlayPair(this, slot) : null;
        String tf = slot >= 0 ? WidgetOverlayService.overlayTf(this, slot) : null;
        String uses = slot >= 0
                ? "Uses your first Pair Chart tab: " + WidgetOverlay.shortName(pair) + (tf != null && tf.length() > 0 ? " " + tf : "") + "."
                : "No Pair Chart floating tab is on. Turn on a Pair Chart tab first; the lock card uses it.";
        LinearLayout info = new LinearLayout(this);
        info.setOrientation(LinearLayout.VERTICAL);
        info.setBackground(card());
        int cp = dp(12);
        info.setPadding(cp, cp, cp, cp);
        LinearLayout.LayoutParams ilp = wrap();
        ilp.topMargin = dp(12);
        info.setLayoutParams(ilp);
        info.addView(text("Lock screen card", 15, COL_TEXT, true));
        TextView body = text("Shows a small card over the lock screen when you turn the screen on while locked. Tap the card to open the full Pair Chart card. Changes save at once.\n"
                + uses + "\n"
                + "Full-screen notifications: " + (fsi ? "allowed" : "NOT allowed") + " \u00b7 App notifications: " + (notif ? "on" : "OFF") + "\n"
                + "Last: " + LockCardTest.status(this), 12.5f, COL_DIM, false);
        body.setLineSpacing(0f, 1.25f);
        LinearLayout.LayoutParams blp = wrap();
        blp.topMargin = dp(5);
        info.addView(body, blp);
        root.addView(info);

        // On / off button (same switch as in Overlay widgets).
        Button tgl = button(on ? "Lock screen card: ON \u25b8 tap to turn off" : "Lock screen card: OFF \u25b8 tap to turn on", !on, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(LockCardSettingsActivity.this);
                boolean now = !LockCardTest.isOn(LockCardSettingsActivity.this);
                LockCardTest.setOn(LockCardSettingsActivity.this, now);
                if (now) {
                    askNotifications();
                    AdrStatusService.ensureRunning(LockCardSettingsActivity.this);
                    if (!LockCardTest.fsiAllowed(LockCardSettingsActivity.this)) openFullScreenSettings();
                }
                render();
            }
        });
        LinearLayout.LayoutParams tglp = wrap();
        tglp.topMargin = dp(10);
        tgl.setLayoutParams(tglp);
        root.addView(tgl);
        Button fsiBtn = smallButton(fsi ? "Full-screen notifications: allowed" : "Allow full-screen notifications",
                COL_BLUE_BTN, COL_BTN_LINE, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(LockCardSettingsActivity.this);
                openFullScreenSettings();
            }
        });
        LinearLayout.LayoutParams flp = wrap();
        flp.topMargin = dp(6);
        fsiBtn.setLayoutParams(flp);
        root.addView(fsiBtn);

        // Preview on a wallpaper-like box.
        root.addView(section("Preview"));
        FrameLayout box = new FrameLayout(this);
        GradientDrawable wall = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{0xFF1B2A4A, 0xFF3B2C5E, 0xFF0E1526});
        wall.setCornerRadius(dp(14));
        box.setBackground(wall);
        box.addView(LockCardStyle.compactView(this, slot, null), LockCardStyle.params(this, true));
        LinearLayout.LayoutParams pvlp = wrap();
        pvlp.height = dp(270);
        pvlp.topMargin = dp(8);
        root.addView(box, pvlp);
        root.addView(hint("Preview only. Lock the phone and turn the screen on to see the real card."));

        // Position.
        root.addView(section("Position"));
        root.addView(hint("Tap an anchor. Top left is the default."));
        for (int r = 0; r < 3; r++) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            LinearLayout.LayoutParams rlp = wrap();
            rlp.topMargin = dp(r == 0 ? 8 : 6);
            row.setLayoutParams(rlp);
            for (int col = 0; col < 3; col++) {
                final String key = LockCardStyle.POS_KEYS[r * 3 + col];
                boolean cur = key.equals(LockCardStyle.pos(this));
                Button b = makeButton((cur ? "\u2713 " : "") + LockCardStyle.POS_NAMES[r * 3 + col],
                        cur ? COL_ACCENT : COL_BLUE_BTN, cur ? 0 : COL_BTN_LINE, cur ? COL_BG : COL_TEXT, 12.5f,
                        new View.OnClickListener() {
                            @Override
                            public void onClick(View v) {
                                Haptic.tick(LockCardSettingsActivity.this);
                                LockCardStyle.putString(LockCardSettingsActivity.this, LockCardStyle.K_POS, key);
                                render();
                            }
                        });
                b.setMinWidth(0);
                b.setMinimumWidth(0);
                b.setPadding(dp(2), dp(9), dp(2), dp(9));
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
                if (col > 0) lp.leftMargin = dp(6);
                row.addView(b, lp);
            }
            root.addView(row);
        }
        root.addView(stepper("Offset X: " + signed(LockCardStyle.dx(this)) + " dp",
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        bumpInt(LockCardStyle.K_DX, LockCardStyle.DEF_OFFSET, -LockCardStyle.STEP_OFFSET, -LockCardStyle.MAX_OFFSET, LockCardStyle.MAX_OFFSET);
                    }
                },
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        bumpInt(LockCardStyle.K_DX, LockCardStyle.DEF_OFFSET, LockCardStyle.STEP_OFFSET, -LockCardStyle.MAX_OFFSET, LockCardStyle.MAX_OFFSET);
                    }
                }));
        root.addView(stepper("Offset Y: " + signed(LockCardStyle.dy(this)) + " dp",
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        bumpInt(LockCardStyle.K_DY, LockCardStyle.DEF_OFFSET, -LockCardStyle.STEP_OFFSET, -LockCardStyle.MAX_OFFSET, LockCardStyle.MAX_OFFSET);
                    }
                },
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        bumpInt(LockCardStyle.K_DY, LockCardStyle.DEF_OFFSET, LockCardStyle.STEP_OFFSET, -LockCardStyle.MAX_OFFSET, LockCardStyle.MAX_OFFSET);
                    }
                }));
        addButton(button("Reset position (top left)", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(LockCardSettingsActivity.this);
                LockCardStyle.putString(LockCardSettingsActivity.this, LockCardStyle.K_POS, "TL");
                LockCardStyle.putInt(LockCardSettingsActivity.this, LockCardStyle.K_DX, 0);
                LockCardStyle.putInt(LockCardSettingsActivity.this, LockCardStyle.K_DY, 0);
                render();
                toast("Position reset: top left");
            }
        }));
        root.addView(hint("Offsets move the card 8 dp per tap, up to 320 dp; the card stops at the screen edge. The anchor grid moves it to any corner, side or the center."));

        // Size and shape.
        root.addView(section("Size and shape"));
        root.addView(stepper("Width: " + LockCardStyle.width(this) + " dp",
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        bumpInt(LockCardStyle.K_WIDTH, LockCardStyle.DEF_WIDTH, -LockCardStyle.STEP_WIDTH, LockCardStyle.MIN_WIDTH, LockCardStyle.MAX_WIDTH);
                    }
                },
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        bumpInt(LockCardStyle.K_WIDTH, LockCardStyle.DEF_WIDTH, LockCardStyle.STEP_WIDTH, LockCardStyle.MIN_WIDTH, LockCardStyle.MAX_WIDTH);
                    }
                }));
        root.addView(stepper("Text size: " + LockCardStyle.text(this) + " %",
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        bumpInt(LockCardStyle.K_TEXT, LockCardStyle.DEF_TEXT, -LockCardStyle.STEP_TEXT, LockCardStyle.MIN_TEXT, LockCardStyle.MAX_TEXT);
                    }
                },
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        bumpInt(LockCardStyle.K_TEXT, LockCardStyle.DEF_TEXT, LockCardStyle.STEP_TEXT, LockCardStyle.MIN_TEXT, LockCardStyle.MAX_TEXT);
                    }
                }));
        root.addView(stepper("Corner radius: " + LockCardStyle.radius(this) + " dp",
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        bumpInt(LockCardStyle.K_RADIUS, LockCardStyle.DEF_RADIUS, -LockCardStyle.STEP_RADIUS, LockCardStyle.MIN_RADIUS, LockCardStyle.MAX_RADIUS);
                    }
                },
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        bumpInt(LockCardStyle.K_RADIUS, LockCardStyle.DEF_RADIUS, LockCardStyle.STEP_RADIUS, LockCardStyle.MIN_RADIUS, LockCardStyle.MAX_RADIUS);
                    }
                }));
        root.addView(toggle("Border", LockCardStyle.border(this), LockCardStyle.K_BORDER));
        root.addView(toggle("Text shadow", LockCardStyle.shadow(this), LockCardStyle.K_SHADOW));
        root.addView(hint("Width 140-340 dp (default 232) \u00b7 text size 80-140 % (default 100) \u00b7 corner radius 0-32 dp (default 16)."));

        // Colors.
        root.addView(section("Colors"));
        root.addView(stepper("Background: " + alphaText(LockCardStyle.bgAlpha(this)),
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        bumpInt(LockCardStyle.K_BG_ALPHA, LockCardStyle.DEF_ALPHA, -LockCardStyle.STEP_ALPHA, 0, 100);
                    }
                },
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        bumpInt(LockCardStyle.K_BG_ALPHA, LockCardStyle.DEF_ALPHA, LockCardStyle.STEP_ALPHA, 0, 100);
                    }
                }));
        root.addView(cycleButton("Background tone: " + LockCardStyle.bgToneName(this) + " \u25b8 tap to switch",
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        Haptic.tick(LockCardSettingsActivity.this);
                        LockCardStyle.putString(LockCardSettingsActivity.this, LockCardStyle.K_BG_TONE,
                                "light".equals(LockCardStyle.bgTone(LockCardSettingsActivity.this)) ? "dark" : "light");
                        render();
                    }
                }));
        root.addView(cycleButton("Text color: " + ("white".equals(LockCardStyle.ink(this)) ? "White" : "Dark") + " \u25b8 tap to switch",
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        Haptic.tick(LockCardSettingsActivity.this);
                        LockCardStyle.putString(LockCardSettingsActivity.this, LockCardStyle.K_INK,
                                "white".equals(LockCardStyle.ink(LockCardSettingsActivity.this)) ? "dark" : "white");
                        render();
                    }
                }));
        root.addView(cycleButton("Accent dot: " + LockCardStyle.dotName(LockCardStyle.dotKey(this)) + " \u25b8 tap to change",
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        Haptic.tick(LockCardSettingsActivity.this);
                        LockCardStyle.putString(LockCardSettingsActivity.this, LockCardStyle.K_DOT,
                                LockCardStyle.nextDot(LockCardStyle.dotKey(LockCardSettingsActivity.this)));
                        render();
                    }
                }));
        root.addView(toggle("Dim screen behind card", LockCardStyle.dim(this), LockCardStyle.K_DIM));
        root.addView(hint("Background 0 % = fully transparent (default), 100 % = solid. Dark tone is a dark navy fill. White text is the default for transparent cards on the lock screen. Accent dot: Green, Blue, Gold or Pink."));

        // Content.
        root.addView(section("Content"));
        root.addView(toggle("Show dot", LockCardStyle.showDot(this), LockCardStyle.K_SHOW_DOT));
        root.addView(toggle("Show open trade P/L", LockCardStyle.showPl(this), LockCardStyle.K_SHOW_PL));
        root.addView(toggle("Show tap hint", LockCardStyle.showHint(this), LockCardStyle.K_SHOW_HINT));
        root.addView(hint("The card always uses your first Pair Chart floating tab. The P/L line shows only when that pair has an open trade on the E8 SIM account."));

        // Reset all look settings.
        root.addView(section("Reset"));
        addButton(button("Reset all look settings", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(LockCardSettingsActivity.this);
                LockCardStyle.reset(LockCardSettingsActivity.this);
                render();
                toast("Lock card look reset: transparent, top left");
            }
        }));
        root.addView(hint("Default look: transparent, top left, 232 dp, white text, shadow on, text size 100 %, corner radius 16 dp, border off, dot on, P/L on, hint on, dim off. The on / off switch stays."));

        addButton(button("Done \u2039 Back to Overlay widgets", true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(LockCardSettingsActivity.this);
                finish();
            }
        }));

        if (keepY > 0) {
            scroll.post(new Runnable() {
                @Override
                public void run() {
                    scroll.scrollTo(0, keepY);
                }
            });
        }
    }

    // ---------- helpers ----------

    private void bumpInt(final String key, int def, int delta, int min, int max) {
        int cur = Api.prefs(this).getInt(key, def);
        int next = LockCardStyle.clamp(cur + delta, min, max);
        Haptic.tick(this);
        LockCardStyle.putInt(this, key, next);
        render();
    }

    private String signed(int v) {
        return (v > 0 ? "+" : "") + v;
    }

    private String alphaText(int a) {
        return a + " %" + (a == 0 ? " (transparent)" : a == 100 ? " (solid)" : "");
    }

    private View stepper(String label, View.OnClickListener minus, View.OnClickListener plus) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setLayoutParams(wrapWithTop(dp(8)));
        TextView tv = text(label, 14, COL_TEXT, false);
        row.addView(tv, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        Button m = smallButton("\u2212", COL_BLUE_BTN, COL_BTN_LINE, minus);
        LinearLayout.LayoutParams mlp = new LinearLayout.LayoutParams(dp(50), LinearLayout.LayoutParams.WRAP_CONTENT);
        mlp.leftMargin = dp(6);
        row.addView(m, mlp);
        Button p = smallButton("+", COL_BLUE_BTN, COL_BTN_LINE, plus);
        LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(dp(50), LinearLayout.LayoutParams.WRAP_CONTENT);
        plp.leftMargin = dp(6);
        row.addView(p, plp);
        return row;
    }

    private Button toggle(String name, boolean on, final String key) {
        return button(name + ": " + (on ? "ON \u25b8 tap to turn off" : "OFF \u25b8 tap to turn on"), false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(LockCardSettingsActivity.this);
                LockCardStyle.putBool(LockCardSettingsActivity.this, key, !Api.prefs(LockCardSettingsActivity.this).getBoolean(key, false));
                render();
            }
        });
    }

    private Button cycleButton(String label, View.OnClickListener l) {
        return button(label, false, l);
    }

    private void addButton(Button b) {
        LinearLayout.LayoutParams lp = wrap();
        lp.topMargin = dp(10);
        b.setLayoutParams(lp);
        root.addView(b);
    }

    private void addHint(String s) {
        root.addView(hint(s));
    }

    private TextView hint(String s) {
        TextView t = text(s, 12, COL_DIM, false);
        t.setLineSpacing(0f, 1.2f);
        LinearLayout.LayoutParams lp = wrap();
        lp.topMargin = dp(6);
        lp.leftMargin = dp(2);
        t.setLayoutParams(lp);
        return t;
    }

    private TextView section(String s) {
        TextView t = text(s.toUpperCase(), 11.5f, COL_DIM, true);
        t.setLetterSpacing(0.06f);
        LinearLayout.LayoutParams lp = wrap();
        lp.topMargin = dp(18);
        t.setLayoutParams(lp);
        return t;
    }

    private void askNotifications() {
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            try {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7);
            } catch (Exception ignored) {
            }
        }
    }

    private void openFullScreenSettings() {
        try {
            startActivity(LockCardTest.fullScreenSettings(this));
        } catch (Exception e) {
            try {
                Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                i.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                startActivity(i);
            } catch (Exception ignored) {
            }
        }
    }

    private void toast(String s) {
        try {
            Toast.makeText(getApplicationContext(), s, Toast.LENGTH_SHORT).show();
        } catch (Exception ignored) {
        }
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

    private LinearLayout.LayoutParams wrapWithTop(int top) {
        LinearLayout.LayoutParams lp = wrap();
        lp.topMargin = top;
        return lp;
    }

    private GradientDrawable card() {
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(12));
        g.setColor(COL_CARD);
        g.setStroke(dp(1), COL_LINE);
        return g;
    }

    private Button button(String label, boolean primary, View.OnClickListener l) {
        return makeButton(label, primary ? COL_ACCENT : COL_BLUE_BTN, primary ? 0 : COL_BTN_LINE, primary ? COL_BG : COL_TEXT, 15, l);
    }

    private Button smallButton(String label, int bg, int line, View.OnClickListener l) {
        return makeButton(label, bg, line, COL_TEXT, 13, l);
    }

    private Button makeButton(String label, int bg, int stroke, int textColor, float sp, View.OnClickListener l) {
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
