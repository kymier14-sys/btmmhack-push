package com.btmmhack.botwidget;

import android.app.Activity;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * Confirmation dialog for the widget FLATTEN cell (also opened by the FLATTEN
 * header). It asks the alert Worker to queue ONE close-only flatten command for
 * the phone demo bot, then polls the public status until the open NSDQ trade is
 * gone or a timeout. Close-only: the command is executed by the phone bot on
 * the E8 SIM demo account; it cannot open a trade. Demo only, not advice.
 */
public class FlattenActivity extends Activity {
    private static final int COL_CARD = 0xFF101A2D;
    private static final int COL_TEXT = 0xFFE6EDF6;
    private static final int COL_DIM = 0xFF8AA0BD;
    private static final int COL_LINE = 0xFF1D2B44;
    private static final int COL_RED_BTN = 0xFFC0392B;
    private static final int COL_BLUE_BTN = 0xFF17325A;
    private static final int COL_GREEN = 0xFF7EE2A8;
    private static final int COL_AMBER = 0xFFFFD84D;
    private static final int POLL_TRIES = 24;
    private static final long POLL_MS = 2500L;

    private TextView status;
    private Button flatten;
    private Button close;
    private volatile boolean working = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int p = dp(18);
        root.setPadding(p, p, p, dp(14));
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(14));
        bg.setColor(COL_CARD);
        bg.setStroke(dp(1), COL_LINE);
        root.setBackground(bg);
        setContentView(root);

        root.addView(text("Flatten NSDQ demo position?", 19, COL_TEXT, true));

        TextView detail = text("", 13, COL_DIM, false);
        LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        dlp.topMargin = dp(10);
        detail.setLayoutParams(dlp);
        detail.setLineSpacing(0f, 1.25f);
        root.addView(detail);

        status = text("", 13, COL_TEXT, true);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        slp.topMargin = dp(10);
        status.setLayoutParams(slp);
        root.addView(status);

        LinearLayout buttons = new LinearLayout(this);
        buttons.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        blp.topMargin = dp(14);
        buttons.setLayoutParams(blp);

        flatten = button("Flatten now", COL_RED_BTN, COL_TEXT, true);
        LinearLayout.LayoutParams fp = new LinearLayout.LayoutParams(
                0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        fp.rightMargin = dp(8);
        flatten.setLayoutParams(fp);
        buttons.addView(flatten);

        close = button("Cancel", COL_BLUE_BTN, COL_TEXT, false);
        close.setLayoutParams(new LinearLayout.LayoutParams(
                0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        buttons.addView(close);
        root.addView(buttons);

        Display d = Display.build(this);
        boolean live = "LIVE".equals(d.state);
        boolean can = d.hasData && d.hasOpenTrade && live;

        StringBuilder b = new StringBuilder();
        b.append("Bot state: ").append(d.state);
        if (d.hasData) b.append(" \u00b7 ").append(d.modeText).append(" \u00b7 ").append(d.openText);
        b.append("\n");
        if (!d.hasData) {
            b.append("No bot status yet. Open the app, tap Refresh now or Start live updates, then try again.");
        } else if (!d.hasOpenTrade) {
            b.append("The bot is flat. No NSDQ position is open, so there is nothing to flatten.");
        } else if (!live) {
            b.append("The status is not live (").append(d.state).append("). Wait until the widget shows LIVE, then try again.");
        } else {
            b.append(d.line).append("\n\n");
            b.append("This sends a close command to the phone bot. The bot closes the NSDQ position and cancels "
                    + "working NSDQ orders on the E8 SIM demo account only. It cannot open a trade. "
                    + "Not financial advice.");
        }
        detail.setText(b.toString());

        if (can) {
            status.setText("Confirm with Flatten now.");
            status.setTextColor(COL_AMBER);
        } else {
            status.setText("");
            flatten.setVisibility(View.GONE);
        }
        close.setText(can ? "Cancel" : "Close");

        flatten.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                startFlatten();
            }
        });
        close.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                finish();
            }
        });
    }

    private void startFlatten() {
        if (working) return;
        working = true;
        flatten.setEnabled(false);
        flatten.setText("Flattening...");
        close.setText("Close");
        status.setTextColor(COL_AMBER);
        status.setText("Sending flatten command...");
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                String err = Api.sendFlatten(getApplicationContext());
                if (err != null) {
                    done(false, "Command not sent: " + err, true);
                    return;
                }
                postStatus("Command sent. Waiting for the phone bot to close the position...", COL_AMBER);
                for (int i = 0; i < POLL_TRIES && !isFinishing(); i++) {
                    sleep(POLL_MS);
                    if (isFinishing()) return;
                    JSONObject o = Api.fetchBotOnce(getApplicationContext());
                    if (o == null) continue;
                    JSONObject data = o.optJSONObject("data");
                    JSONObject bot = data != null ? data.optJSONObject("bot") : null;
                    if (bot == null) continue;
                    if (o.optBoolean("live", false) && bot.isNull("openTrade")) {
                        done(true, "Flat. The position is closed.", false);
                        return;
                    }
                }
                done(false, "Not flat yet. The bot did not confirm the close. Check the widget or the /bot page, then try again.", true);
            }
        }, "flatten");
        t.start();
    }

    private void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException ignored) {
            // Finish the dialog check loop early.
        }
    }

    private void postStatus(final String msg, final int color) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (isFinishing()) return;
                status.setTextColor(color);
                status.setText(msg);
            }
        });
    }

    private void done(final boolean ok, final String msg, final boolean canRetry) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (isFinishing()) return;
                working = false;
                status.setTextColor(ok ? COL_GREEN : COL_AMBER);
                status.setText(msg);
                close.setText("Close");
                if (canRetry) {
                    flatten.setVisibility(View.VISIBLE);
                    flatten.setEnabled(true);
                    flatten.setText("Retry flatten");
                } else {
                    flatten.setVisibility(View.GONE);
                }
            }
        });
    }

    private TextView text(String s, float sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private Button button(String label, int bgColor, int fgColor, boolean bold) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(15);
        b.setTextColor(fgColor);
        if (bold) b.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(10));
        g.setColor(bgColor);
        b.setBackground(g);
        b.setPadding(dp(10), dp(10), dp(10), dp(10));
        return b;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
