package com.btmmhack.adrwidget;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Locale;

/**
 * AI Desk LIVE (v3.55, build 2). Two modes from Settings > AI Desk > LIVE voice:
 *   A (default) Phone speech + Google TTS (free): Google speech hears the question, the desk
 *     answers, the phone reads the answer aloud.
 *   B Gemini Live API voice: AudioRecord 16 kHz PCM goes to the phone server
 *     (POST /api/desk/live), Gemini Live answers with voice, AudioTrack plays 24 kHz PCM.
 * Both modes show the words and the answer on the card. No orders. Not financial advice.
 */
public class DeskLiveActivity extends Activity {
    private static final int REQ_SPEECH = 31;
    private static final int REQ_MIC = 32;
    private static final int SR = 16000;
    private static final int OUT_SR = 24000;
    private static final int MAX_RECORD_BYTES = 20 * SR * 2; // 20 s, mono, 16-bit

    private static final int C_ERR = 0xFFFFB4B4;
    private static final int C_ERR_BG = 0xFF3B1D28;
    private static final int C_OK_BG = 0xFF152A4A;

    private FrameLayout root;
    private FrameLayout micCircle;
    private TextView statusView;
    private TextView hintView;
    private LinearLayout heardBlock;
    private TextView heardView;
    private LinearLayout answerBlock;
    private TextView answerLabel;
    private TextView answerView;
    private TextView endBtn;
    private TextView mainBtn;
    private TextView modeTag;

    private boolean geminiMode = false;
    private String phase = "READY";
    private boolean recording = false;
    private boolean playing = false;
    private boolean destroyed = false;
    private AudioTrack track = null;
    private final ByteArrayOutputStream pcm = new ByteArrayOutputStream();
    private TextToSpeech tts = null;
    private boolean ttsReady = false;
    private boolean ttsInitDone = false;
    private String pendingSpeak = null;
    private int utterSeq = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            getWindow().setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        } catch (Exception ignored) {
        }
        geminiMode = DeskSettings.LIVE_GEMINI.equals(DeskSettings.live(Api.prefs(this).getString(DeskSettings.K_LIVE, DeskSettings.LIVE_PHONE)));
        root = new FrameLayout(this);
        root.setBackgroundColor(0x99000000);
        setContentView(root);
        buildUi();
        if (!geminiMode) initTts();
        setPhase("READY", "Tap TAP TO TALK and speak. Google speech hears you; the phone reads the answer aloud.", geminiMode ? "" : "Free mode. No Gemini Live call.", "TAP TO TALK", true);
    }

    private int dp(float v) {
        return AiDeskOverlay.dp(this, v);
    }

    private LinearLayout.LayoutParams matchWrap() {
        return new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    }

    private LinearLayout.LayoutParams topGap(float d) {
        LinearLayout.LayoutParams p = matchWrap();
        p.topMargin = dp(d);
        return p;
    }

    private void buildUi() {
        FrameLayout.LayoutParams slp = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER);
        slp.leftMargin = dp(14);
        slp.rightMargin = dp(14);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(false);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setBackground(AiDeskOverlay.box(AiDeskOverlay.NAVY, 22f, 1f, AiDeskOverlay.NAVY_LINE, this));
        scroll.setClipToOutline(true);
        root.addView(scroll, slp);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        card.setPadding(p, dp(13), p, dp(14));
        scroll.addView(card, matchWrap());

        // Header: sparkle, AI DESK · LIVE, mode pill
        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        FrameLayout sp = new FrameLayout(this);
        sp.addView(new AiDeskOverlay.SparkView(this, AiDeskOverlay.PURPLE, true), new FrameLayout.LayoutParams(dp(15), dp(15), Gravity.CENTER));
        head.addView(sp, new LinearLayout.LayoutParams(dp(17), dp(17)));
        TextView title = AiDeskOverlay.tv(this, "AI DESK \u00b7 LIVE", 12f, AiDeskOverlay.WHITE, true);
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        tlp.leftMargin = dp(6);
        head.addView(title, tlp);
        modeTag = AiDeskOverlay.tv(this, geminiMode ? "GEMINI LIVE \u00b7 B" : "PHONE VOICE \u00b7 A", 7.6f, AiDeskOverlay.WHITE, true);
        modeTag.setLetterSpacing(0.05f);
        modeTag.setPadding(dp(8), dp(3), dp(8), dp(3));
        modeTag.setBackground(AiDeskOverlay.box(0xFF33406A, 9f, 1f, 0xFF4B5C8C, this));
        head.addView(modeTag);
        card.addView(head, matchWrap());

        // Mic circle
        FrameLayout micWrap = new FrameLayout(this);
        micCircle = new FrameLayout(this);
        micCircle.setBackground(micBg(0));
        FrameLayout.LayoutParams mlp = new FrameLayout.LayoutParams(dp(104), dp(104), Gravity.CENTER);
        micWrap.addView(micCircle, mlp);
        FrameLayout ic = new FrameLayout(this);
        ic.addView(new AiDeskOverlay.IconView(this, AiDeskOverlay.IconView.K_MIC, AiDeskOverlay.WHITE), new FrameLayout.LayoutParams(dp(36), dp(36), Gravity.CENTER));
        micCircle.addView(ic, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        LinearLayout.LayoutParams mwlp = matchWrap();
        mwlp.topMargin = dp(14);
        card.addView(micWrap, mwlp);

        statusView = AiDeskOverlay.tv(this, "", 12.5f, AiDeskOverlay.NAVY_TX, true);
        statusView.setGravity(Gravity.CENTER_HORIZONTAL);
        statusView.setLineSpacing(0f, 1.15f);
        card.addView(statusView, topGap(12));

        hintView = AiDeskOverlay.tv(this, "", 9.5f, AiDeskOverlay.NAVY_DIM, false);
        hintView.setGravity(Gravity.CENTER_HORIZONTAL);
        hintView.setLineSpacing(0f, 1.12f);
        card.addView(hintView, topGap(5));

        // "You said" block
        heardBlock = new LinearLayout(this);
        heardBlock.setOrientation(LinearLayout.VERTICAL);
        TextView hl = AiDeskOverlay.tv(this, "YOU SAID", 8.2f, AiDeskOverlay.NAVY_DIM, true);
        hl.setLetterSpacing(0.06f);
        heardBlock.addView(hl);
        heardView = AiDeskOverlay.tv(this, "", 11.5f, AiDeskOverlay.NAVY_TX, false);
        heardView.setLineSpacing(0f, 1.12f);
        heardView.setBackground(AiDeskOverlay.box(AiDeskOverlay.NAVY_2, 10f, 0, 0, this));
        heardView.setPadding(dp(10), dp(8), dp(10), dp(8));
        heardBlock.addView(heardView, topGap(4));
        heardBlock.setVisibility(View.GONE);
        card.addView(heardBlock, topGap(12));

        // Answer block
        answerBlock = new LinearLayout(this);
        answerBlock.setOrientation(LinearLayout.VERTICAL);
        answerLabel = AiDeskOverlay.tv(this, "ANSWER", 8.2f, AiDeskOverlay.NAVY_DIM, true);
        answerLabel.setLetterSpacing(0.06f);
        answerBlock.addView(answerLabel);
        answerView = AiDeskOverlay.tv(this, "", 12.5f, AiDeskOverlay.WHITE, false);
        answerView.setLineSpacing(0f, 1.2f);
        answerView.setPadding(dp(10), dp(9), dp(10), dp(9));
        answerView.setTextIsSelectable(true);
        answerBlock.addView(answerView, topGap(4));
        answerBlock.setVisibility(View.GONE);
        card.addView(answerBlock, topGap(10));

        // Footer buttons: END + primary
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        endBtn = liveButton("END", false);
        endBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(DeskLiveActivity.this);
                finish();
            }
        });
        mainBtn = liveButton("TAP TO TALK", true);
        mainBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(DeskLiveActivity.this);
                onMainTap();
            }
        });
        LinearLayout.LayoutParams l1 = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        row.addView(endBtn, l1);
        LinearLayout.LayoutParams l2 = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.6f);
        l2.leftMargin = dp(8);
        row.addView(mainBtn, l2);
        card.addView(row, topGap(14));

        TextView foot = AiDeskOverlay.tv(this, "Research only. No orders. Not financial advice.", 8f, AiDeskOverlay.NAVY_DIM, false);
        foot.setGravity(Gravity.CENTER_HORIZONTAL);
        card.addView(foot, topGap(9));
    }

    private GradientDrawable micBg(int state) {
        // 0 ready, 1 listening, 2 thinking, 3 speaking/answer
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.OVAL);
        if (state == 1) {
            g.setColors(new int[] { 0xFFE5484D, 0xFFD96570 });
            g.setOrientation(GradientDrawable.Orientation.TL_BR);
            g.setStroke(dp(4), 0x55FFB4B4);
        } else if (state == 2) {
            g.setColor(AiDeskOverlay.NAVY_2);
            g.setStroke(dp(3), 0xFF4B5C8C);
        } else if (state == 3) {
            g.setColors(new int[] { AiDeskOverlay.BLUE, AiDeskOverlay.PURPLE });
            g.setOrientation(GradientDrawable.Orientation.TL_BR);
            g.setStroke(dp(3), 0x554DA3FF);
        } else {
            g.setColors(new int[] { AiDeskOverlay.BLUE, AiDeskOverlay.PURPLE, 0xFFD96570 });
            g.setOrientation(GradientDrawable.Orientation.TL_BR);
        }
        return g;
    }

    private TextView liveButton(String text, boolean primary) {
        TextView b = AiDeskOverlay.tv(this, text, 11.5f, primary ? AiDeskOverlay.WHITE : AiDeskOverlay.NAVY_TX, true);
        b.setGravity(Gravity.CENTER);
        b.setSingleLine(true);
        b.setMinHeight(dp(44));
        b.setPadding(dp(8), 0, dp(8), 0);
        if (primary) b.setBackground(AiDeskOverlay.grad(this, 22f));
        else b.setBackground(AiDeskOverlay.box(AiDeskOverlay.NAVY_2, 22f, 1f, AiDeskOverlay.NAVY_LINE, this));
        b.setClickable(true);
        return b;
    }

    private void setPhase(String newPhase, String status, String hint, String primaryText, boolean primaryOn) {
        phase = newPhase == null ? "READY" : newPhase;
        if (statusView != null) statusView.setText(status == null ? "" : status);
        if (hintView != null) {
            hintView.setText(hint == null ? "" : hint);
            hintView.setVisibility(hint == null || hint.length() == 0 ? View.GONE : View.VISIBLE);
        }
        if (mainBtn != null) {
            mainBtn.setText(primaryText);
            mainBtn.setEnabled(primaryOn);
            mainBtn.setClickable(primaryOn);
            mainBtn.setAlpha(primaryOn ? 1f : 0.55f);
        }
        int st = 0;
        if ("LISTENING".equals(phase) || "RECORDING".equals(phase)) st = 1;
        else if ("THINKING".equals(phase)) st = 2;
        else if ("SPEAKING".equals(phase) || "ANSWER".equals(phase)) st = 3;
        if (micCircle != null) micCircle.setBackground(micBg(st));
    }

    private void onMainTap() {
        if ("RECORDING".equals(phase)) {
            stopRecording();
            return;
        }
        if ("READY".equals(phase) || "ANSWER".equals(phase)) {
            if (geminiMode) startGeminiTalk();
            else startPhoneTalk();
        }
    }

    // ---------- mode A: phone speech + Google TTS ----------

    private void initTts() {
        try {
            tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
                @Override
                public void onInit(int status) {
                    ttsInitDone = true;
                    if (destroyed) return;
                    ttsReady = status == TextToSpeech.SUCCESS && tts != null;
                    if (ttsReady) {
                        try {
                            tts.setLanguage(Locale.US);
                        } catch (Exception ignored) {
                        }
                        try {
                            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                                @Override
                                public void onStart(String utteranceId) {
                                }

                                @Override
                                public void onDone(String utteranceId) {
                                    spokenDone(utteranceId);
                                }

                                @Override
                                public void onError(String utteranceId) {
                                    spokenDone(utteranceId);
                                }
                            });
                        } catch (Exception ignored) {
                        }
                        if (pendingSpeak != null) {
                            String s = pendingSpeak;
                            pendingSpeak = null;
                            speakNow(s);
                        }
                    } else if (pendingSpeak != null) {
                        pendingSpeak = null;
                        runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                if ("SPEAKING".equals(phase)) setPhase("ANSWER", "Google TTS is not ready. Read the answer below.", "Tap TAP TO TALK to ask again.", "TAP TO TALK", true);
                            }
                        });
                    }
                }
            });
        } catch (Exception e) {
            tts = null;
            ttsReady = false;
            ttsInitDone = true;
        }
    }

    private void startPhoneTalk() {
        stopTts();
        try {
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-US");
            i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Ask the AI Desk");
            i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            setPhase("LISTENING", "Listening\u2026 say your question in the Google speech screen.", "", "LISTENING\u2026", false);
            startActivityForResult(i, REQ_SPEECH);
        } catch (Exception e) {
            setPhase("ERROR", "Speech recognition is not available on this phone.", "Use the VOICE tile in the AI Desk panel, or switch LIVE to Gemini Live in Settings.", "TAP TO TALK", true);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_SPEECH) return;
        if ("LISTENING".equals(phase) == false) return;
        String words = "";
        if (resultCode == RESULT_OK && data != null) {
            ArrayList<String> list = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (list != null && !list.isEmpty() && list.get(0) != null) words = list.get(0).replaceAll("\\s+", " ").trim();
        }
        if (words.length() == 0) {
            setPhase("READY", "I did not hear words.", "Tap TAP TO TALK and try again.", "TAP TO TALK", true);
            return;
        }
        if (words.length() > 600) words = words.substring(0, 600);
        sendAsk(words);
    }

    private void sendAsk(String q) {
        showHeard(q);
        hideAnswer();
        setPhase("THINKING", "Thinking\u2026 the desk is working on your question.", "Local backup can take up to a few minutes.", "THINKING\u2026", false);
        final String json;
        try {
            JSONObject req = new JSONObject();
            req.put("q", q);
            req.put("src", "live");
            json = req.toString();
        } catch (Exception e) {
            setPhase("ERROR", "Could not send the question.", "", "TAP TO TALK", true);
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                final Api.PostResult r = Api.postDeskAsk(DeskLiveActivity.this, json, 240000);
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (destroyed || isFinishing()) return;
                        onAskReply(r);
                    }
                });
            }
        }).start();
    }

    private void onAskReply(Api.PostResult r) {
        AiDesk.AskReply a = null;
        if (r != null && r.code == 200 && r.body != null) a = AiDesk.parseAskReply(r.body);
        if (a == null || !a.ok) {
            String err = r != null && r.err != null && r.err.length() > 0 ? r.err : (a != null && a.error.length() > 0 ? a.error : "Server not reachable.");
            showError(err);
            return;
        }
        showAnswer(a.answer, false);
        if (tts != null && ttsReady) {
            setPhase("SPEAKING", "Speaking the answer\u2026", "Tap END to stop. Tap TAP TO TALK after the voice stops.", "TAP TO TALK", false);
            speakNow(a.answer);
        } else if (tts != null && !ttsInitDone) {
            // TTS init is still running: speak when onInit finishes.
            pendingSpeak = a.answer;
            setPhase("SPEAKING", "Speaking the answer\u2026", "Tap END to stop. Tap TAP TO TALK after the voice stops.", "TAP TO TALK", false);
        } else {
            // TTS is missing or failed to start: keep TAP TO TALK enabled.
            setPhase("ANSWER", "Answer ready.", "Google TTS is not available. Read the answer below.", "TAP TO TALK", true);
        }
    }

    private void speakNow(String text) {
        if (tts == null || !ttsReady || text == null || text.length() == 0) return;
        try {
            utterSeq++;
            String id = "desk-live-" + utterSeq;
            int q = tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id);
            if (q != TextToSpeech.SUCCESS) spokenDone(id);
        } catch (Exception e) {
            spokenDone("err");
        }
    }

    private void spokenDone(String id) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (destroyed || isFinishing()) return;
                if ("SPEAKING".equals(phase)) setPhase("ANSWER", "Answer ready.", "Tap TAP TO TALK to ask again.", "TAP TO TALK", true);
            }
        });
    }

    private void stopTts() {
        try {
            if (tts != null) tts.stop();
        } catch (Exception ignored) {
        }
    }

    // ---------- mode B: Gemini Live API voice ----------

    private void startGeminiTalk() {
        stopAudio();
        if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            try {
                requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, REQ_MIC);
            } catch (Exception e) {
                showError("Microphone permission is needed for Gemini Live voice.");
            }
            return;
        }
        beginRecording();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_MIC) return;
        boolean ok = grantResults != null && grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        if (ok) beginRecording();
        else showError("Microphone permission is needed for Gemini Live voice. Allow it in Android Settings, or switch LIVE to Phone voice in Settings.");
    }

    private void beginRecording() {
        if (destroyed) return;
        pcm.reset();
        recording = true;
        hideTranscript();
        setPhase("RECORDING", "Listening\u2026 speak now, then tap STOP.", "Up to 20 seconds. Hold the phone close. Your voice goes to Gemini Live only when you tap STOP.", "STOP", true);
        new Thread(new Runnable() {
            @Override
            public void run() {
                recordWork();
            }
        }).start();
    }

    private void recordWork() {
        AudioRecord ar = null;
        String err = null;
        try {
            int minBuf = AudioRecord.getMinBufferSize(SR, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            if (minBuf <= 0) {
                err = "This phone cannot record 16 kHz audio.";
            } else {
                int bufSize = Math.max(minBuf, 6400) * 2;
                ar = new AudioRecord(MediaRecorder.AudioSource.MIC, SR, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, bufSize);
                if (ar.getState() != AudioRecord.STATE_INITIALIZED) {
                    err = "The microphone is busy. Close other recording apps and try again.";
                } else {
                    byte[] buf = new byte[3200]; // 0.1 s
                    ar.startRecording();
                    while (recording && !destroyed && pcm.size() < MAX_RECORD_BYTES) {
                        int n = ar.read(buf, 0, buf.length);
                        if (n > 0) {
                            int room = MAX_RECORD_BYTES - pcm.size();
                            pcm.write(buf, 0, Math.min(n, room));
                        } else if (n < 0) {
                            err = "Microphone read failed.";
                            break;
                        }
                    }
                }
            }
        } catch (SecurityException se) {
            err = "Microphone permission was denied.";
        } catch (Throwable t) {
            err = "Could not record audio on this phone.";
        } finally {
            recording = false;
            if (ar != null) {
                try {
                    ar.stop();
                } catch (Exception ignored) {
                }
                try {
                    ar.release();
                } catch (Exception ignored) {
                }
            }
        }
        final String e = err;
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (destroyed || isFinishing()) return;
                finishRecording(e);
            }
        });
    }

    private void stopRecording() {
        if (!recording) return;
        recording = false;
        setPhase("THINKING", "Finishing the recording\u2026", "", "THINKING\u2026", false);
    }

    private void finishRecording(String err) {
        if (err != null) {
            showError(err);
            return;
        }
        if (pcm == null || pcm.size() < 1600) { // under 50 ms: too short
            setPhase("READY", "That was too short.", "Tap TAP TO TALK and speak for at least one second.", "TAP TO TALK", true);
            return;
        }
        sendLive(pcm.toByteArray());
    }

    private void sendLive(byte[] audio) {
        final String b64 = Base64.encodeToString(audio, Base64.NO_WRAP);
        showHeard("(voice)");
        hideAnswer();
        setPhase("THINKING", "Sending your voice to Gemini Live\u2026", "It can take 5 to 20 seconds.", "THINKING\u2026", false);
        final String json;
        try {
            JSONObject req = new JSONObject();
            req.put("audio", b64);
            req.put("src", "live");
            json = req.toString();
        } catch (Exception e) {
            showError("Could not send the voice audio.");
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                final Api.PostResult r = Api.postDeskLive(DeskLiveActivity.this, json, 90000);
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (destroyed || isFinishing()) return;
                        onLiveReply(r);
                    }
                });
            }
        }).start();
    }

    private void onLiveReply(Api.PostResult r) {
        AiDesk.LiveReply a = null;
        if (r != null && r.code == 200 && r.body != null) a = AiDesk.parseLiveReply(r.body);
        if (a == null || !a.ok) {
            String err = r != null && r.err != null && r.err.length() > 0 ? r.err : (a != null && a.error.length() > 0 ? a.error : "Server not reachable.");
            showError(err);
            return;
        }
        if (a.heard != null && a.heard.trim().length() > 0) showHeard(a.heard.trim());
        else if (heardBlock != null) heardBlock.setVisibility(View.GONE);
        showAnswer(a.answer, true);
        byte[] audio = null;
        try {
            if (a.audio != null && a.audio.length() > 0) audio = Base64.decode(a.audio, Base64.DEFAULT);
        } catch (Exception ignored) {
        }
        if (audio == null || audio.length < 2) {
            setPhase("ANSWER", "Answer ready.", "Gemini Live sent no voice audio. Read the answer below.", "TAP TO TALK", true);
            return;
        }
        playPcm(audio);
    }

    private void playPcm(final byte[] audio) {
        stopAudio();
        playing = true;
        setPhase("SPEAKING", "Gemini Live is speaking\u2026", "Tap END to stop.", "SPEAKING\u2026", false);
        new Thread(new Runnable() {
            @Override
            public void run() {
                AudioTrack tr = null;
                try {
                    int minBuf = AudioTrack.getMinBufferSize(OUT_SR, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
                    int bufSize = Math.max(minBuf > 0 ? minBuf : 9600, 9600);
                    AudioTrack.Builder b = new AudioTrack.Builder()
                            .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                            .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(OUT_SR).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                            .setBufferSizeInBytes(bufSize)
                            .setTransferMode(AudioTrack.MODE_STREAM);
                    tr = b.build();
                    track = tr;
                    if (tr.getState() != AudioTrack.STATE_INITIALIZED) return;
                    tr.play();
                    int off = 0;
                    while (off < audio.length && playing && !destroyed) {
                        int n = Math.min(8192, audio.length - off);
                        n = n - (n % 2); // whole 16-bit samples
                        if (n <= 0) break;
                        int w = tr.write(audio, off, n);
                        if (w <= 0) break;
                        off += w;
                    }
                    int frames = audio.length / 2;
                    long deadline = System.currentTimeMillis() + 90000L;
                    while (playing && !destroyed && tr != null && tr.getPlaybackHeadPosition() < frames && System.currentTimeMillis() < deadline) {
                        try {
                            Thread.sleep(40);
                        } catch (InterruptedException ie) {
                            break;
                        }
                    }
                } catch (Throwable ignored) {
                } finally {
                    playing = false;
                    if (track == tr) track = null;
                    if (tr != null) {
                        try {
                            tr.stop();
                        } catch (Exception ignored) {
                        }
                        try {
                            tr.release();
                        } catch (Exception ignored) {
                        }
                    }
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            if (destroyed || isFinishing()) return;
                            if ("SPEAKING".equals(phase)) setPhase("ANSWER", "Answer ready.", "Tap TAP TO TALK to ask again.", "TAP TO TALK", true);
                        }
                    });
                }
            }
        }).start();
    }

    private void stopAudio() {
        playing = false;
        AudioTrack tr = track;
        track = null;
        if (tr != null) {
            try {
                tr.pause();
            } catch (Exception ignored) {
            }
            try {
                tr.flush();
            } catch (Exception ignored) {
            }
            try {
                tr.release();
            } catch (Exception ignored) {
            }
        }
    }

    // ---------- shared blocks ----------

    private void showHeard(String text) {
        if (heardBlock == null || heardView == null) return;
        heardBlock.setVisibility(View.VISIBLE);
        heardView.setText(text == null ? "" : text);
    }

    private void hideAnswer() {
        if (answerBlock != null) answerBlock.setVisibility(View.GONE);
    }

    private void hideTranscript() {
        hideAnswer();
        if (heardBlock != null) heardBlock.setVisibility(View.GONE);
    }

    private void showAnswer(String answer, boolean gemini) {
        if (answerBlock == null || answerView == null) return;
        answerBlock.setVisibility(View.VISIBLE);
        answerLabel.setText(gemini ? "GEMINI LIVE" : "ANSWER");
        answerLabel.setTextColor(AiDeskOverlay.NAVY_DIM);
        answerView.setText(answer == null ? "" : answer);
        answerView.setTextColor(AiDeskOverlay.WHITE);
        answerView.setBackground(AiDeskOverlay.box(C_OK_BG, 10f, 1f, AiDeskOverlay.NAVY_LINE, this));
    }

    private void showError(String err) {
        if (answerBlock == null || answerView == null) return;
        answerBlock.setVisibility(View.VISIBLE);
        answerLabel.setText("WHAT HAPPENED");
        answerLabel.setTextColor(C_ERR);
        answerView.setText(err == null ? "Something went wrong." : err);
        answerView.setTextColor(C_ERR);
        answerView.setBackground(AiDeskOverlay.box(C_ERR_BG, 10f, 1f, 0xFF6A3342, this));
        setPhase("ERROR", "The LIVE request did not finish.", "Read the note below. You can try again.", "TAP TO TALK", true);
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        recording = false;
        playing = false;
        stopAudio();
        stopTts();
        try {
            if (tts != null) tts.shutdown();
        } catch (Exception ignored) {
        }
        tts = null;
        super.onDestroy();
    }
}
