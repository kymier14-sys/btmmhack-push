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
 * Pair picker shown when a Pair Chart widget is added to the home screen
 * (android:configure in chart_widget_info.xml) and when a floating pair tab
 * (Pair Chart or MM Cycle Guide) picks its pair. It lists the full E8 catalog
 * (grouped: Forex, Indices, Commodities, Crypto); one widget shows one pair.
 * A tap saves the pair for this widget id, draws the widget, sends the widget
 * pair lists to the phone server and returns RESULT_OK; Back cancels the
 * widget add. A 13th different Pair Chart pair is blocked: the E8 plan allows
 * 12 monitored pairs. The MM Cycle Guide has no pair limit.
 */
public class ChartConfigActivity extends Activity {
    private static final int COL_GROUP = 0xFF9FB0C4;
    private static final int COL_FULL = 0xFFE5A50A;
    private int appWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID;
    private LinearLayout list;
    private TextView status;
    private boolean picked = false;
    /** True when the picker was opened by an MM Cycle Guide floating tab (any E8 symbol, no pair limit). */
    private boolean mmWidget = false;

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
            int ovSlot = WidgetOverlay.slotOf(appWidgetId);
            if (ovSlot >= 0) {
                // Floating widget tab (v3.36 / v3.37): a slot id is not a launcher widget, so the kind comes from prefs.
                String k = WidgetOverlayService.kindOf(this, ovSlot);
                mmWidget = WidgetOverlay.KIND_MM.equals(k);
            } else {
                android.appwidget.AppWidgetProviderInfo info = AppWidgetManager.getInstance(this).getAppWidgetInfo(appWidgetId);
                mmWidget = info != null && info.provider != null && MmPlaybookWidgetProvider.class.getName().equals(info.provider.getClassName());
            }
        } catch (Exception ignored) {
        }
        list = findViewById(R.id.cf_list);
        status = findViewById(R.id.cf_status);
        if (mmWidget) {
            TextView title = findViewById(R.id.cf_title);
            title.setText("Pick a symbol for the MM Cycle Guide");
            TextView sub = findViewById(R.id.cf_sub);
            sub.setText("Any E8 pair works: full catalog grouped as Forex, Indices, Commodities and Crypto. The floating card shows the next-session playbook schematic from the MM Cycle Guide (15-minute bars). One card shows one symbol. Its picked symbols sync to the phone server automatically. Guide only: no orders. Not financial advice.");
        }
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
        if (mmWidget) {
            status.setText("Tap a pair. One tab shows one symbol. Full E8 catalog: no pair limit. Picked symbols sync to the phone server.");
            return;
        }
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
        if (!mmWidget) {
            List<String> cur = ChartWidgetProvider.widgetPairs(this);
            if (!cur.contains(e8) && cur.size() >= ChartData.MAX_WIDGET_PAIRS) {
                status.setText("12 pairs max (E8 call limit). Remove a chart widget first.");
                status.setTextColor(COL_FULL);
                return;
            }
        }
        picked = true;
        Haptic.tick(this);
        if (mmWidget) {
            MmPlaybookWidgetProvider.setSymbol(this, appWidgetId, e8);
            MmPlaybookWidgetProvider.renderOne(this, appWidgetId);
            MmPlaybookWidgetProvider.refreshOnce(this);
        } else {
            ChartWidgetProvider.setPair(this, appWidgetId, e8);
            ChartWidgetProvider.renderOne(this, appWidgetId);
        }
        // The phone server follows the Pair Chart widgets and the MM Cycle Guide symbols.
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
