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
 * Pair picker shown when a Pair Chart or High/Low Break widget is added to
 * the home screen (android:configure in chart_widget_info.xml and
 * hl_widget_info.xml). It lists the full E8 catalog (grouped: Forex, Indices,
 * Commodities, Crypto), one widget shows one pair. A tap saves the pair for
 * this widget id (the widget provider is read from the widget info), draws
 * the widget, sends the widget pair list to the phone server (the monitored
 * pairs follow the home screen widgets) and returns RESULT_OK; Back cancels
 * the widget add. A 13th different pair is blocked: the E8 plan allows 12
 * monitored pairs.
 */
public class ChartConfigActivity extends Activity {
    private static final int COL_GROUP = 0xFF9FB0C4;
    private static final int COL_FULL = 0xFFE5A50A;
    private int appWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID;
    private LinearLayout list;
    private TextView status;
    private boolean picked = false;
    /** True when the picker was opened by a High/Low Break widget (else Pair Chart). */
    private boolean hlWidget = false;
    /** True when the picker was opened by a Pattern Agent widget. */
    private boolean patWidget = false;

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
        try {
            android.appwidget.AppWidgetProviderInfo info = AppWidgetManager.getInstance(this).getAppWidgetInfo(appWidgetId);
            hlWidget = info != null && info.provider != null && HlWidgetProvider.class.getName().equals(info.provider.getClassName());
            patWidget = info != null && info.provider != null && PatternAgentWidgetProvider.class.getName().equals(info.provider.getClassName());
        } catch (Exception ignored) {
        }
        list = findViewById(R.id.cf_list);
        status = findViewById(R.id.cf_status);
        fill(ChartData.watchlistGroups());
        showCount();
        // Refresh the full E8 pair list in the background; the list updates when it arrives.
        final Context app = getApplicationContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                final String err = Api.fetchCatalog(app);
                final List<ChartData.Group> groups = ChartData.catalogFromPayload(Api.savedCatalog(app));
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (isFinishing() || picked) return;
                        if (!groups.isEmpty()) fill(groups);
                        if (err != null) {
                            status.setText("Offline list shown (" + err + ")");
                        } else {
                            showCount();
                        }
                    }
                });
            }
        }).start();
    }

    /** Status line: pair count on the home screen, with the 12-pair limit note. */
    private void showCount() {
        int n = ChartWidgetProvider.widgetPairs(this).size();
        if (n >= ChartData.MAX_WIDGET_PAIRS) {
            status.setText("12 different pairs on the home screen (max). Pick one of them, or remove a chart widget first.");
        } else {
            status.setText("Tap a pair. One widget shows one pair. The monitored pairs follow your chart widgets (" + n + " of " + ChartData.MAX_WIDGET_PAIRS + ").");
        }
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
        List<String> cur = ChartWidgetProvider.widgetPairs(this);
        if (!cur.contains(e8) && cur.size() >= ChartData.MAX_WIDGET_PAIRS) {
            status.setText("12 pairs max (E8 call limit). Remove a chart widget first.");
            status.setTextColor(COL_FULL);
            return;
        }
        picked = true;
        Haptic.tick(this);
        if (hlWidget) {
            HlWidgetProvider.setPair(this, appWidgetId, e8);
            HlWidgetProvider.renderOne(this, appWidgetId);
        } else if (patWidget) {
            PatternAgentWidgetProvider.setPair(this, appWidgetId, e8);
            PatternAgentWidgetProvider.renderOne(this, appWidgetId);
        } else {
            ChartWidgetProvider.setPair(this, appWidgetId, e8);
            ChartWidgetProvider.renderOne(this, appWidgetId);
        }
        // The monitored pairs on the phone server follow the home screen widgets.
        ChartWidgetProvider.syncPairs(this);
        Intent res = new Intent();
        res.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        setResult(RESULT_OK, res);
        finish();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
