package com.btmmhack.adrwidget;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputFilter;
import android.text.InputType;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;

/**
 * AI Desk preview and answer card (v3.55, build 2). One card over the app:
 *   - Preview: picture / file / spoken words, the default question (CHANGE when the
 *     setting is Default + Change), CANCEL and SEND.
 *   - Answer: the question, the desk answer, DONE and OPEN DESK.
 * With the setting "Answer: /desk page", a successful answer opens /desk instead of the card.
 * Pictures and files stay in the app cache until this screen closes and are not saved on
 * the server. Research UI only. Not financial advice.
 */
public class DeskPreviewActivity extends Activity {
    private static final String E_SRC = "com.btmmhack.adrwidget.PREV_SRC";
    private static final String E_PATH = "com.btmmhack.adrwidget.PREV_PATH";
    private static final String E_NAME = "com.btmmhack.adrwidget.PREV_NAME";
    private static final String E_MIME = "com.btmmhack.adrwidget.PREV_MIME";
    private static final String E_Q = "com.btmmhack.adrwidget.PREV_Q";

    private static final int C_ERR = 0xFFB42318;
    private static final int C_ERR_BG = 0xFFFDECEC;

    private FrameLayout root;
    private String src = "";
    private String path = null;
    private String name = "";
    private String mime = "";
    private String presetQuestion = null;
    private String question = "";
    private boolean editing = false;
    private boolean sending = false;
    private boolean changeAllowed = true;
    private TextView qView;
    private EditText qEdit;
    private TextView changeBtn;
    private TextView statusView;
    private TextView cancelBtn;
    private TextView sendBtn;

    static void show(Context c, String src, String path, String name, String mime, String presetQuestion) {
        if (c == null) return;
        Intent i = new Intent(c, DeskPreviewActivity.class);
        i.putExtra(E_SRC, src == null ? "" : src);
        if (path != null) i.putExtra(E_PATH, path);
        i.putExtra(E_NAME, name == null ? "" : name);
        i.putExtra(E_MIME, mime == null ? "" : mime);
        if (presetQuestion != null) i.putExtra(E_Q, presetQuestion);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            getWindow().setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        } catch (Exception ignored) {
        }
        Intent in = getIntent();
        src = in != null && in.getStringExtra(E_SRC) != null ? in.getStringExtra(E_SRC) : "";
        path = in != null ? in.getStringExtra(E_PATH) : null;
        name = in != null && in.getStringExtra(E_NAME) != null ? in.getStringExtra(E_NAME) : "";
        mime = in != null && in.getStringExtra(E_MIME) != null ? in.getStringExtra(E_MIME) : "";
        presetQuestion = in != null ? in.getStringExtra(E_Q) : null;
        if ("voice".equals(src)) {
            String pq = presetQuestion == null ? "" : presetQuestion.replaceAll("\\s+", " ").trim();
            if (pq.length() > 600) pq = pq.substring(0, 600);
            question = pq;
        } else {
            question = DeskSettings.defaultQuestion(src, name);
        }
        DeskMedia.cleanOld(this);
        root = new FrameLayout(this);
        root.setBackgroundColor(0x99000000);
        setContentView(root);
        renderPreview();
    }

    private int dp(float v) {
        return AiDeskOverlay.dp(this, v);
    }

    /** Scroll card frame with margins, lavender, corner 18 dp. Rebuilt for preview / answer. */
    private LinearLayout newCard(String pill, boolean answer, boolean error) {
        root.removeAllViews();
        FrameLayout.LayoutParams slp = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER);
        slp.leftMargin = dp(14);
        slp.rightMargin = dp(14);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(false);
        scroll.setVerticalScrollBarEnabled(false);
        GradientDrawable bg = AiDeskOverlay.box(AiDeskOverlay.LAV, 18f, 1f, AiDeskOverlay.LAV_EDGE, this);
        scroll.setBackground(bg);
        scroll.setClipToOutline(true);
        root.addView(scroll, slp);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        int p = dp(13);
        card.setPadding(p, dp(11), p, dp(12));
        scroll.addView(card, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT));

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        FrameLayout sp = new FrameLayout(this);
        sp.addView(new AiDeskOverlay.SparkView(this, AiDeskOverlay.PURPLE, false), new FrameLayout.LayoutParams(dp(13), dp(13), Gravity.CENTER));
        head.addView(sp, new LinearLayout.LayoutParams(dp(15), dp(15)));
        TextView title = AiDeskOverlay.tv(this, "AI DESK \u00b7 " + DeskSettings.srcTitle(src), 11.5f, AiDeskOverlay.INK, true);
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        tlp.leftMargin = dp(5);
        head.addView(title, tlp);
        TextView tag = AiDeskOverlay.tv(this, pill, 7.6f, error ? C_ERR : (answer ? AiDeskOverlay.WHITE : AiDeskOverlay.PURPLE_DK), true);
        tag.setLetterSpacing(0.05f);
        tag.setPadding(dp(7), dp(3), dp(7), dp(3));
        tag.setBackground(AiDeskOverlay.box(error ? C_ERR_BG : (answer ? AiDeskOverlay.PURPLE : 0xFFE8E2FA), 9f, 0, 0, this));
        head.addView(tag);
        card.addView(head, matchWrap());
        return card;
    }

    private LinearLayout.LayoutParams matchWrap() {
        return new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    }

    private LinearLayout.LayoutParams topGap(float dp) {
        LinearLayout.LayoutParams p = matchWrap();
        p.topMargin = dp(dp);
        return p;
    }

    private TextView pillButton(String text, boolean primary) {
        TextView b = AiDeskOverlay.tv(this, text, 11.5f, primary ? AiDeskOverlay.WHITE : AiDeskOverlay.PURPLE_DK, true);
        b.setGravity(Gravity.CENTER);
        b.setSingleLine(true);
        b.setMinHeight(dp(44));
        b.setPadding(dp(8), 0, dp(8), 0);
        if (primary) b.setBackground(AiDeskOverlay.grad(this, 22f));
        else b.setBackground(AiDeskOverlay.box(0xFFEDE9F8, 22f, 1f, AiDeskOverlay.LAV_EDGE, this));
        b.setClickable(true);
        return b;
    }

    private LinearLayout buttonRow(TextView left, TextView right) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams l1 = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        row.addView(left, l1);
        LinearLayout.LayoutParams l2 = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.35f);
        l2.leftMargin = dp(8);
        row.addView(right, l2);
        return row;
    }

    private TextView smallLabel(String s, int color) {
        TextView t = AiDeskOverlay.tv(this, s, 8.2f, color, true);
        t.setLetterSpacing(0.06f);
        return t;
    }

    // ---------- preview ----------

    private void renderPreview() {
        sending = false;
        editing = false;
        LinearLayout card = newCard("PRIVATE INPUT", false, false);

        // Picture or file content
        boolean isVoice = "voice".equals(src);
        boolean isImage = DeskSettings.isImage(mime) && path != null;
        boolean isText = ("text/plain".equals(DeskSettings.mime(mime)) || "text/csv".equals(DeskSettings.mime(mime))) && path != null;
        File file = path != null ? new File(path) : null;
        if (isVoice) {
            TextView said = smallLabel("YOU SAID", AiDeskOverlay.GREY);
            card.addView(said, topGap(10));
        } else if (isImage && file != null) {
            FrameLayout box = new FrameLayout(this);
            box.setBackground(AiDeskOverlay.box(AiDeskOverlay.NAVY, 12f, 0, 0, this));
            ImageView iv = new ImageView(this);
            iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
            iv.setPadding(dp(4), dp(4), dp(4), dp(4));
            iv.setContentDescription("Picture preview: " + name);
            try {
                Bitmap bmp = DeskMedia.decodeScaled(file, 1024);
                if (bmp != null) iv.setImageBitmap(bmp);
            } catch (Throwable ignored) {
            }
            box.addView(iv, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
            LinearLayout.LayoutParams blp = matchWrap();
            blp.topMargin = dp(10);
            blp.height = dp(160);
            card.addView(box, blp);
            if (name != null && name.length() > 0) {
                TextView nm = AiDeskOverlay.tv(this, DeskSettings.cleanName(name) + "  \u00b7  " + DeskSettings.sizeText(file != null ? file.length() : 0), 9.5f, AiDeskOverlay.GREY, false);
                nm.setSingleLine(true);
                nm.setEllipsize(TextUtils.TruncateAt.MIDDLE);
                card.addView(nm, topGap(4));
            }
        } else if (file != null) {
            // File info row (PDF, text, CSV)
            LinearLayout info = new LinearLayout(this);
            info.setOrientation(LinearLayout.HORIZONTAL);
            info.setGravity(Gravity.CENTER_VERTICAL);
            String m = DeskSettings.mime(mime);
            String badge = m.equals("application/pdf") ? "PDF" : m.equals("text/csv") ? "CSV" : "TXT";
            TextView b = AiDeskOverlay.tv(this, badge, 9.5f, AiDeskOverlay.WHITE, true);
            b.setGravity(Gravity.CENTER);
            b.setBackground(AiDeskOverlay.box(m.equals("application/pdf") ? AiDeskOverlay.ROSE_IC : (m.equals("text/csv") ? AiDeskOverlay.AMBER_IC : AiDeskOverlay.PURPLE_IC), 9f, 0, 0, this));
            info.addView(b, new LinearLayout.LayoutParams(dp(38), dp(38)));
            LinearLayout col = new LinearLayout(this);
            col.setOrientation(LinearLayout.VERTICAL);
            LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
            clp.leftMargin = dp(9);
            info.addView(col, clp);
            TextView fn = AiDeskOverlay.tv(this, DeskSettings.cleanName(name), 12.5f, AiDeskOverlay.INK, true);
            fn.setSingleLine(true);
            fn.setEllipsize(TextUtils.TruncateAt.MIDDLE);
            col.addView(fn);
            col.addView(AiDeskOverlay.tv(this, m + "  \u00b7  " + DeskSettings.sizeText(file.length()), 9.5f, AiDeskOverlay.GREY, false));
            LinearLayout.LayoutParams ilp = matchWrap();
            ilp.topMargin = dp(10);
            card.addView(info, ilp);
            if (isText) {
                String head = DeskMedia.readTextHead(file, 700).trim();
                if (head.length() > 0) {
                    TextView pv = AiDeskOverlay.tv(this, head, 10.5f, AiDeskOverlay.INK, false);
                    pv.setTypeface(Typeface.MONOSPACE);
                    pv.setBackground(AiDeskOverlay.box(0xFFEEEAF8, 10f, 1f, AiDeskOverlay.LAV_EDGE, this));
                    pv.setPadding(dp(9), dp(8), dp(9), dp(8));
                    pv.setMaxLines(8);
                    pv.setEllipsize(TextUtils.TruncateAt.END);
                    pv.setTextIsSelectable(false);
                    card.addView(pv, topGap(8));
                }
            }
        }

        // Question label + CHANGE. The setting covers SCREEN, CAMERA, GALLERY and FILE.
        // VOICE always keeps CHANGE so a misheard word can be fixed.
        changeAllowed = isVoice || DeskSettings.Q_CHANGE.equals(DeskSettings.question(Api.prefs(this).getString(DeskSettings.K_QUESTION, DeskSettings.Q_CHANGE)));
        LinearLayout qHead = new LinearLayout(this);
        qHead.setOrientation(LinearLayout.HORIZONTAL);
        qHead.setGravity(Gravity.CENTER_VERTICAL);
        qHead.addView(smallLabel(isVoice ? "YOUR QUESTION" : "QUESTION", AiDeskOverlay.GREY), new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        changeBtn = AiDeskOverlay.tv(this, "CHANGE", 8.5f, AiDeskOverlay.PURPLE_DK, true);
        changeBtn.setPadding(dp(8), dp(4), dp(8), dp(4));
        changeBtn.setBackground(AiDeskOverlay.box(0xFFE8E2FA, 9f, 1f, AiDeskOverlay.LAV_EDGE, this));
        changeBtn.setClickable(true);
        changeBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                startEditing();
            }
        });
        if (changeAllowed) qHead.addView(changeBtn);
        LinearLayout.LayoutParams qhlp = matchWrap();
        qhlp.topMargin = dp(10);
        card.addView(qHead, qhlp);

        qView = AiDeskOverlay.tv(this, question, 12.5f, AiDeskOverlay.INK, false);
        qView.setLineSpacing(0f, 1.12f);
        qView.setBackground(AiDeskOverlay.box(0xFFFFFFFF, 10f, 1f, AiDeskOverlay.LAV_EDGE, this));
        qView.setPadding(dp(10), dp(8), dp(10), dp(8));
        card.addView(qView, topGap(5));

        qEdit = new EditText(this);
        qEdit.setText(question);
        qEdit.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        qEdit.setTextColor(AiDeskOverlay.INK);
        qEdit.setHintTextColor(AiDeskOverlay.GREY);
        qEdit.setHint("Type your question");
        qEdit.setBackground(AiDeskOverlay.box(0xFFFFFFFF, 10f, 1.5f, AiDeskOverlay.PURPLE, this));
        qEdit.setPadding(dp(10), dp(8), dp(10), dp(8));
        qEdit.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        qEdit.setFilters(new InputFilter[] { new InputFilter.LengthFilter(600) });
        qEdit.setMinLines(2);
        qEdit.setMaxLines(4);
        qEdit.setVisibility(View.GONE);
        card.addView(qEdit, topGap(5));

        TextView note = AiDeskOverlay.tv(this, inputNote(), 8.5f, AiDeskOverlay.GREY, false);
        note.setLineSpacing(0f, 1.1f);
        card.addView(note, topGap(8));

        statusView = AiDeskOverlay.tv(this, "", 10.5f, AiDeskOverlay.PURPLE_DK, true);
        statusView.setVisibility(View.GONE);
        card.addView(statusView, topGap(6));

        cancelBtn = pillButton("CANCEL", false);
        cancelBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (!sending) finish();
            }
        });
        sendBtn = pillButton("SEND", true);
        sendBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                send();
            }
        });
        card.addView(buttonRow(cancelBtn, sendBtn), topGap(12));

        TextView foot = AiDeskOverlay.tv(this, previewFooter(), 8f, 0xFF8A8AA8, false);
        foot.setGravity(Gravity.CENTER_HORIZONTAL);
        card.addView(foot, topGap(8));
    }

    private String previewFooter() {
        if ("voice".equals(src)) return "Your words go to the desk as text. No audio is recorded.";
        return "Pictures and files go to Gemini. Not saved on the server.";
    }

    private String inputNote() {
        if ("voice".equals(src)) return "Check the words. SEND asks the desk; CANCEL throws them away.";
        if ("file".equals(src)) return "The file goes to Gemini only. It is not saved on the server.";
        return "The picture goes to Gemini only. It stays in the app until you tap SEND.";
    }

    private void startEditing() {
        if (sending || !changeAllowed || qEdit == null) return;
        editing = true;
        if (qEdit.getText() == null || qEdit.getText().length() == 0) qEdit.setText(question);
        qView.setVisibility(View.GONE);
        changeBtn.setVisibility(View.GONE);
        qEdit.setVisibility(View.VISIBLE);
        qEdit.requestFocus();
        qEdit.setSelection(qEdit.getText().length());
        try {
            InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (imm != null) imm.showSoftInput(qEdit, InputMethodManager.SHOW_IMPLICIT);
        } catch (Exception ignored) {
        }
    }

    private String currentQuestion() {
        if (editing && qEdit != null) return qEdit.getText() == null ? "" : qEdit.getText().toString().replaceAll("\\s+", " ").trim();
        return question == null ? "" : question.trim();
    }

    private void hideKeyboard() {
        try {
            InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (imm != null && getCurrentFocus() != null) imm.hideSoftInputFromWindow(getCurrentFocus().getWindowToken(), 0);
        } catch (Exception ignored) {
        }
    }

    private void send() {
        if (sending) return;
        final String q = currentQuestion();
        if (q.length() == 0) {
            toast("Type a question first.");
            if (editing && qEdit != null) qEdit.requestFocus();
            return;
        }
        if (q.length() > 600) {
            toast("The question is longer than 600 characters.");
            return;
        }
        final String pathForSend = path;
        if (pathForSend != null && pathForSend.length() > 0) {
            File f = new File(pathForSend);
            if (!f.exists()) {
                toast("The file is gone. Pick it again.");
                return;
            }
            if (f.length() > DeskMedia.MAX_FILE) {
                toast("File is larger than 6 MB.");
                return;
            }
        }
        final String nameForSend = DeskSettings.cleanName(name);
        final String mimeForSend = DeskSettings.mime(mime);
        final String srcForSend = src == null ? "" : src;
        sending = true;
        editing = false;
        hideKeyboard();
        setButtonsEnabled(false);
        if (statusView != null) {
            statusView.setText(localLikely() ? "Thinking\u2026 local model: this can take a few minutes." : "Thinking\u2026 the desk is reading your input.");
            statusView.setVisibility(View.VISIBLE);
        }
        if (sendBtn != null) sendBtn.setText("THINKING\u2026");
        new Thread(new Runnable() {
            @Override
            public void run() {
                String json;
                try {
                    // Read, base64-encode and build the JSON off the UI thread (files can be 6 MB).
                    JSONObject req = new JSONObject();
                    req.put("q", q);
                    if (srcForSend.length() > 0) req.put("src", srcForSend);
                    if (pathForSend != null && pathForSend.length() > 0) {
                        req.put("name", nameForSend);
                        req.put("mime", mimeForSend);
                        req.put("data", DeskMedia.fileBase64(new File(pathForSend)));
                    }
                    json = req.toString();
                } catch (final Exception e) {
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            if (isFinishing() || isDestroyed()) return;
                            sending = false;
                            showAnswer(q, null, null, "Could not read the input: " + shortMsg(e));
                        }
                    });
                    return;
                }
                final Api.PostResult r = Api.postDeskAsk(DeskPreviewActivity.this, json, 240000);
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (isFinishing() || isDestroyed()) return;
                        onReply(q, r);
                    }
                });
            }
        }).start();
    }

    private boolean localLikely() {
        String raw = Api.prefs(this).getString(Api.K_PS_PAYLOAD, null);
        // Text-only voice questions can fall back to the local model; pictures/files never do.
        return path == null && raw != null && raw.contains("\"aiMode\":\"local\"");
    }

    private void setButtonsEnabled(boolean on) {
        if (cancelBtn != null) {
            cancelBtn.setEnabled(on);
            cancelBtn.setAlpha(on ? 1f : 0.5f);
            cancelBtn.setClickable(on);
        }
        if (sendBtn != null) {
            sendBtn.setEnabled(on);
            sendBtn.setAlpha(on ? 1f : 0.5f);
            sendBtn.setClickable(on);
        }
        if (changeBtn != null) changeBtn.setClickable(on && changeAllowed);
        if (qEdit != null) qEdit.setEnabled(on);
    }

    private void onReply(String q, Api.PostResult r) {
        sending = false;
        AiDesk.AskReply a = null;
        if (r != null && r.code == 200 && r.body != null) {
            a = AiDesk.parseAskReply(r.body);
        }
        if (a == null || !a.ok) {
            String err = r != null && r.err != null && r.err.length() > 0 ? r.err : (a != null && a.error.length() > 0 ? a.error : "Server not reachable.");
            showAnswer(q, null, null, err);
            return;
        }
        String answerMode = DeskSettings.answers(Api.prefs(this).getString(DeskSettings.K_ANSWERS, DeskSettings.ANS_CARD));
        if (DeskSettings.ANS_PAGE.equals(answerMode)) {
            openDesk();
            finish();
            return;
        }
        showAnswer(q, a.answer, a.engine, null);
    }

    // ---------- answer card ----------

    private void showAnswer(String q, String answer, String engine, String error) {
        hideKeyboard();
        boolean err = error != null;
        LinearLayout card = newCard(err ? "ERROR" : "ANSWER", !err, err);
        TextView qlab = smallLabel("YOU ASKED", AiDeskOverlay.GREY);
        card.addView(qlab, topGap(10));
        TextView qv = AiDeskOverlay.tv(this, q, 11.5f, AiDeskOverlay.INK, false);
        qv.setBackground(AiDeskOverlay.box(0xFFFFFFFF, 10f, 1f, AiDeskOverlay.LAV_EDGE, this));
        qv.setPadding(dp(10), dp(7), dp(10), dp(7));
        qv.setLineSpacing(0f, 1.1f);
        card.addView(qv, topGap(5));

        card.addView(smallLabel(err ? "WHAT HAPPENED" : "ANSWER", AiDeskOverlay.GREY), topGap(11));
        TextView av = AiDeskOverlay.tv(this, err ? error : answer, 13f, err ? C_ERR : AiDeskOverlay.INK, false);
        av.setLineSpacing(0f, 1.2f);
        av.setBackground(AiDeskOverlay.box(err ? C_ERR_BG : 0xFFFFFFFF, 10f, 1f, err ? 0xFFF1C6C2 : AiDeskOverlay.LAV_EDGE, this));
        av.setPadding(dp(10), dp(9), dp(10), dp(9));
        av.setTextIsSelectable(true);
        card.addView(av, topGap(5));

        if (!err) {
            String eng = "local".equals(engine) ? "Local backup model" : "Gemini";
            TextView meta = AiDeskOverlay.tv(this, eng + " \u00b7 research note \u00b7 not financial advice", 8.5f, AiDeskOverlay.GREY, false);
            card.addView(meta, topGap(6));
            if (path != null) card.addView(AiDeskOverlay.tv(this, "The picture or file was not saved on the server.", 8.2f, AiDeskOverlay.GREY, false), topGap(2));
        } else {
            card.addView(AiDeskOverlay.tv(this, "OPEN DESK shows the feed and the current engine state.", 8.5f, AiDeskOverlay.GREY, false), topGap(6));
        }

        TextView done = pillButton("DONE", false);
        done.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                finish();
            }
        });
        TextView open = pillButton("OPEN DESK", true);
        open.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                openDesk();
                finish();
            }
        });
        card.addView(buttonRow(done, open), topGap(12));

        TextView foot = AiDeskOverlay.tv(this, "Research only. No orders. Not financial advice.", 8f, 0xFF8A8AA8, false);
        foot.setGravity(Gravity.CENTER_HORIZONTAL);
        card.addView(foot, topGap(8));
    }

    private void openDesk() {
        String url = AiDesk.deskUrl(Api.BASE);
        try {
            PrivateTabsActivity.open(this, url);
        } catch (Exception e) {
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            } catch (Exception ignored) {
            }
        }
    }

    private static String shortMsg(Throwable t) {
        if (t == null) return "?";
        String m = t.getMessage();
        if (m != null && m.length() > 70) m = m.substring(0, 70) + "...";
        return t.getClass().getSimpleName() + (m != null ? ": " + m : "");
    }

    private void toast(String s) {
        try {
            Toast.makeText(getApplicationContext(), s, Toast.LENGTH_SHORT).show();
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (path != null) DeskMedia.deleteTemp(this, path);
    }
}
