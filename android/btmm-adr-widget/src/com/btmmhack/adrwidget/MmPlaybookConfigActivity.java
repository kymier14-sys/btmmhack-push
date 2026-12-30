package com.btmmhack.adrwidget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Typeface;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/**
 * Symbol picker shown when the MM Cycle Guide widget is added to the home screen
 * (android:configure in mm_playbook_widget_info.xml). It lists the full E8
 * catalog (grouped: Forex, Indices, Commodities, Crypto), the same source as
 * the Pair Chart picker, and has no 12-pair limit. One widget shows one symbol.
 * A tap saves the symbol for this widget id, draws the widget, starts one
 * background data refresh and returns RESULT_OK; Back cancels the widget add.
 * Read only guide schematic; no orders. Not financial advice.
 */
public class MmPlaybookConfigActivity extends Activity {
    private static final int COL_GROUP = 0xFF9FB0C4;
    private int appWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID;
    private boolean picked = false;
    private LinearLayout list;
    private TextView status;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setResult(RESULT_CANCELED);
        setContentView(R.layout.activity_chart_config);
        Intent launcher = getIntent();
        Bundle extras = launcher != null ? launcher.getExtras() : null;
        if (extras != null) {
            appWidgetId = extras.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        }
        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish();
            return;
        }
        TextView title = findViewById(R.id.cf_title);
        title.setText("Pick a symbol for the MM Cycle Guide widget");
        TextView sub = findViewById(R.id.cf_sub);
        sub.setText("Any E8 pair works: full catalog grouped as Forex, Indices, Commodities and Crypto. The widget shows the next-session playbook schematic from the MM Cycle Guide (15-minute bars): projected Asia box, bear and bull cycle paths, T1/T2, PDH/PDL and ADR(14) rails. One widget shows one symbol. Its picked symbols sync to the phone server automatically. Tap the widget to open the full guide on the phone server. Guide only: no orders. Not financial advice.");
        status = findViewById(R.id.cf_status);
        list = findViewById(R.id.cf_list);
        final Context app = getApplicationContext();
        // Show the saved full catalog at once when it exists, else the 12-pair watchlist.
        List<ChartData.Group> saved = ChartData.catalogFromPayload(Api.savedCatalog(app));
        fill(!saved.isEmpty() ? saved : ChartData.watchlistGroups());
        status.setText("Tap a pair. One widget shows one pair. Full E8 catalog: no pair limit.");
        // Refresh the full E8 pair list in the background; the list updates when it arrives.
        new Thread(new Runnable() {
            @Override
            public void run() {
                final String err = Api.fetchCatalog(app);
                final List<ChartData.Group> groups = ChartData.catalogFromPayload(Api.savedCatalog(app));
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (isFinishing() || picked) return;
                        if (!groups.isEmpty()) {
                            fill(groups);
                            status.setText("Tap a pair. One widget shows one pair. Full E8 catalog: " + countOf(groups) + " pairs.");
                        } else if (err != null) {
                            status.setText("Offline list shown (" + err + ")");
                        }
                    }
                });
            }
        }).start();
    }

    private static int countOf(List<ChartData.Group> groups) {
        int n = 0;
        for (ChartData.Group g : groups) n += g.items.size();
        return n;
    }

    private void fill(List<ChartData.Group> groups) {
        list.removeAllViews();
        for (final ChartData.Group g : groups) {
            if (g.items.isEmpty()) continue;
            if (g.label != null && g.label.length() > 0) {
                TextView head = new TextView(this);
                head.setText(g.label.toUpperCase());
                head.setTextColor(COL_GROUP);
                head.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
                head.setTypeface(Typeface.DEFAULT_BOLD);
                int hp = dp(6);
                head.setPadding(dp(2), hp, dp(2), hp);
                list.addView(head);
            }
            for (final ChartData.Choice ch : g.items) {
                View row = getLayoutInflater().inflate(R.layout.chart_config_row, list, false);
                TextView sym = row.findViewById(R.id.cr_sym);
                TextView name = row.findViewById(R.id.cr_name);
                sym.setText(ch.name);
                name.setText(ch.display);
                row.setOnClickListener(new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        choose(ch.e8);
                    }
                });
                list.addView(row);
            }
        }
    }

    private void choose(String e8) {
        if (picked) return;
        picked = true;
        Haptic.tick(this);
        MmPlaybookWidgetProvider.setSymbol(this, appWidgetId, e8);
        MmPlaybookWidgetProvider.renderOne(this, appWidgetId);
        MmPlaybookWidgetProvider.refreshOnce(this);
        ChartWidgetProvider.syncPairs(this);
        status.setText("Saved " + e8 + " for this widget.");
        Intent res = new Intent();
        res.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        setResult(RESULT_OK, res);
        finish();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
