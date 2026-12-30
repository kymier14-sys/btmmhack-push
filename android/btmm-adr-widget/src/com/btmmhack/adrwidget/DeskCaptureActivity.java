package com.btmmhack.adrwidget;

import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.speech.RecognizerIntent;
import android.widget.Toast;

import java.io.File;
import java.util.ArrayList;

/**
 * Invisible helper screen for AI Desk Build 2 input tiles (v3.55). It runs the Android
 * pickers and returns one input to DeskPreviewActivity:
 *   screen  -> Android screen-capture prompt (asks every time) -> AiDeskService captures
 *   camera  -> camera app writes one photo to cache/desk (DeskFileProvider) -> downscale
 *   gallery -> pick one picture -> downscale to max 1280 px JPEG
 *   file    -> pick image, PDF, text or CSV up to 6 MB
 *   voice   -> Google phone speech screen -> the words go to the preview card
 * No input leaves the phone until the user taps SEND on the preview card.
 */
public class DeskCaptureActivity extends Activity {
    static final String EXTRA_SRC = "com.btmmhack.adrwidget.DESK_SRC";
    private static final int REQ_SCREEN = 11;
    private static final int REQ_CAMERA = 12;
    private static final int REQ_GALLERY = 13;
    private static final int REQ_FILE = 14;
    private static final int REQ_VOICE = 15;
    private static final long MAX_GALLERY_COPY = 32L * 1024L * 1024L;
    private static final String ST_STARTED = "cap_started";
    private static final String ST_SRC = "cap_src";
    private static final String ST_CAMERA = "cap_camera";

    private String src = "";
    private File cameraFile = null;
    private boolean started = false;

    /** Open the invisible picker screen from the overlay service or another activity. */
    static void launch(Context from, String src) {
        if (from == null || src == null) return;
        try {
            Intent i = new Intent(from, DeskCaptureActivity.class);
            i.putExtra(EXTRA_SRC, src);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            from.startActivity(i);
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            getWindow().setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        } catch (Exception ignored) {
        }
        // After a re-create (rotation, process death while a picker is open) do not launch the
        // picker again; wait for the result that Android sends to this instance.
        if (savedInstanceState != null && savedInstanceState.getBoolean(ST_STARTED, false)) {
            started = true;
            src = savedInstanceState.getString(ST_SRC, getIntent() != null ? getIntent().getStringExtra(EXTRA_SRC) : "");
            if (src == null) src = "";
            String cp = savedInstanceState.getString(ST_CAMERA);
            if (cp != null && cp.length() > 0) cameraFile = new File(cp);
            return;
        }
        src = getIntent() != null ? getIntent().getStringExtra(EXTRA_SRC) : "";
        if (src == null) src = "";
        started = true;
        DeskMedia.cleanOld(this);
        if ("screen".equals(src)) {
            askScreen();
        } else if ("camera".equals(src)) {
            takePhoto();
        } else if ("gallery".equals(src)) {
            pickGallery();
        } else if ("file".equals(src)) {
            pickFile();
        } else if ("voice".equals(src)) {
            askSpeech();
        } else {
            finish();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        outState.putBoolean(ST_STARTED, started);
        outState.putString(ST_SRC, src);
        if (cameraFile != null) outState.putString(ST_CAMERA, cameraFile.getAbsolutePath());
    }

    private void askScreen() {
        try {
            MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
            if (mpm == null) {
                toast("Screen capture is not available on this phone.");
                finish();
                return;
            }
            // New consent intent every time: Android asks "Start recording or casting?" on each tap.
            startActivityForResult(mpm.createScreenCaptureIntent(), REQ_SCREEN);
        } catch (Exception e) {
            toast("Screen capture is not available on this phone.");
            finish();
        }
    }

    private void takePhoto() {
        try {
            cameraFile = new File(DeskFileProvider.deskDir(this), System.currentTimeMillis() + "-camera.jpg");
            if (!cameraFile.exists()) cameraFile.createNewFile();
            Uri uri = DeskFileProvider.uriFor(this, cameraFile);
            Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            i.putExtra(MediaStore.EXTRA_OUTPUT, uri);
            i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.setClipData(ClipData.newUri(getContentResolver(), "AI Desk photo", uri));
            startActivityForResult(i, REQ_CAMERA);
        } catch (Exception e) {
            if (cameraFile != null) cameraFile.delete();
            cameraFile = null;
            toast("No camera app found.");
            finish();
        }
    }

    private void pickGallery() {
        try {
            Intent i = new Intent(Intent.ACTION_GET_CONTENT);
            i.setType("image/*");
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(Intent.createChooser(i, "Pick a picture"), REQ_GALLERY);
        } catch (Exception e) {
            toast("No gallery app found.");
            finish();
        }
    }

    private void pickFile() {
        try {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.setType("*/*");
            i.putExtra(Intent.EXTRA_MIME_TYPES, new String[] {
                    "image/jpeg", "image/png", "image/webp", "application/pdf", "text/plain", "text/csv", "text/comma-separated-values"
            });
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(i, REQ_FILE);
        } catch (Exception e) {
            toast("No file picker found.");
            finish();
        }
    }

    private void askSpeech() {
        try {
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-US");
            i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak your question for the AI Desk");
            i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            startActivityForResult(i, REQ_VOICE);
        } catch (Exception e) {
            toast("Speech recognition is not available on this phone.");
            finish();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_SCREEN) {
            if (resultCode == RESULT_OK && data != null) {
                try {
                    AiDeskService.captureScreen(this, resultCode, data);
                } catch (Exception e) {
                    toast("Screen capture did not start.");
                }
            }
            finish();
            return;
        }
        if (requestCode == REQ_CAMERA) {
            final File raw = cameraFile;
            cameraFile = null;
            if (resultCode == RESULT_OK && raw != null && raw.length() > 0) {
                final String name = "photo.jpg";
                new Thread(new Runnable() {
                    @Override
                    public void run() {
                        finishImage(raw, "camera", name, true);
                    }
                }).start();
            } else {
                if (raw != null) raw.delete();
                finish();
            }
            return;
        }
        if (requestCode == REQ_GALLERY) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                final Uri uri = data.getData();
                new Thread(new Runnable() {
                    @Override
                    public void run() {
                        galleryWork(uri);
                    }
                }).start();
            } else {
                finish();
            }
            return;
        }
        if (requestCode == REQ_FILE) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                final Uri uri = data.getData();
                new Thread(new Runnable() {
                    @Override
                    public void run() {
                        fileWork(uri);
                    }
                }).start();
            } else {
                finish();
            }
            return;
        }
        if (requestCode == REQ_VOICE) {
            String text = "";
            if (resultCode == RESULT_OK && data != null) {
                ArrayList<String> list = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                if (list != null && !list.isEmpty() && list.get(0) != null) text = list.get(0).trim();
            }
            if (text.length() == 0) {
                toast("No words heard. Tap VOICE and try again.");
                finish();
                return;
            }
            if (text.length() > 600) text = text.substring(0, 600);
            DeskPreviewActivity.show(this, "voice", null, "voice", "", text);
            finish();
            return;
        }
        finish();
    }

    private void galleryWork(Uri uri) {
        File raw = null;
        try {
            raw = DeskMedia.copyUri(this, uri, "picture", MAX_GALLERY_COPY);
            Bitmap bmp = DeskMedia.decodeScaled(raw, DeskMedia.MAX_PX);
            if (bmp == null) {
                raw.delete();
                fail("Could not read that picture.");
                return;
            }
            File out = DeskMedia.saveJpeg(this, bmp, "picture.jpg");
            raw.delete();
            show("gallery", out, "picture.jpg", "image/jpeg", null);
        } catch (Exception e) {
            if (raw != null) raw.delete();
            fail(e.getMessage() != null ? e.getMessage() : "Could not read that picture.");
        }
    }

    private void fileWork(Uri uri) {
        File tmp = null;
        try {
            String name = displayName(uri);
            long reported = displaySize(uri);
            if (reported > DeskMedia.MAX_FILE) {
                fail("File is larger than 6 MB.");
                return;
            }
            String mime = DeskSettings.mime(getContentResolver().getType(uri));
            String byName = DeskSettings.mimeFromName(name);
            if (!DeskSettings.mimeOk(mime)) mime = byName;
            if ("text/comma-separated-values".equals(mime)) mime = "text/csv";
            if (!DeskSettings.mimeOk(mime)) {
                fail("Choose an image, PDF, text or CSV file.");
                return;
            }
            tmp = DeskMedia.copyUri(this, uri, name, DeskMedia.MAX_FILE);
            if (DeskSettings.isImage(mime)) {
                Bitmap bmp = DeskMedia.decodeScaled(tmp, DeskMedia.MAX_PX);
                if (bmp == null) {
                    tmp.delete();
                    fail("Could not read that picture.");
                    return;
                }
                File out = DeskMedia.saveJpeg(this, bmp, name);
                tmp.delete();
                show("file", out, DeskSettings.cleanName(name), "image/jpeg", null);
            } else {
                show("file", tmp, DeskSettings.cleanName(name), mime, null);
            }
        } catch (Exception e) {
            if (tmp != null) tmp.delete();
            fail(e.getMessage() != null ? e.getMessage() : "Could not read that file.");
        }
    }

    private void finishImage(File raw, String src, String name, boolean isCameraRaw) {
        try {
            Bitmap bmp = DeskMedia.decodeScaled(raw, DeskMedia.MAX_PX);
            if (bmp == null) {
                raw.delete();
                fail("Could not read the picture.");
                return;
            }
            File out = DeskMedia.saveJpeg(this, bmp, name);
            if (isCameraRaw) raw.delete();
            show(src, out, DeskSettings.cleanName(name), "image/jpeg", null);
        } catch (Exception e) {
            raw.delete();
            fail(e.getMessage() != null ? e.getMessage() : "Could not read the picture.");
        }
    }

    private void show(final String srcName, final File file, final String name, final String mime, final String presetQuestion) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    DeskPreviewActivity.show(DeskCaptureActivity.this, srcName, file.getAbsolutePath(), name, mime, presetQuestion);
                } catch (Exception e) {
                    DeskMedia.deleteTemp(DeskCaptureActivity.this, file.getAbsolutePath());
                }
                finish();
            }
        });
    }

    private void fail(final String msg) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                toast(msg);
                finish();
            }
        });
    }

    private void toast(String msg) {
        try {
            Toast.makeText(getApplicationContext(), msg, Toast.LENGTH_LONG).show();
        } catch (Exception ignored) {
        }
    }

    private String displayName(Uri uri) {
        Cursor c = null;
        try {
            c = getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null);
            if (c != null && c.moveToFirst()) {
                int i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (i >= 0) {
                    String s = c.getString(i);
                    if (s != null && s.trim().length() > 0) return DeskSettings.cleanName(s);
                }
            }
        } catch (Exception ignored) {
        } finally {
            try {
                if (c != null) c.close();
            } catch (Exception ignored) {
            }
        }
        String seg = uri != null ? uri.getLastPathSegment() : null;
        return DeskSettings.cleanName(seg == null ? "file" : seg);
    }

    private long displaySize(Uri uri) {
        Cursor c = null;
        try {
            c = getContentResolver().query(uri, new String[] { OpenableColumns.SIZE }, null, null, null);
            if (c != null && c.moveToFirst()) {
                int i = c.getColumnIndex(OpenableColumns.SIZE);
                if (i >= 0 && !c.isNull(i)) return c.getLong(i);
            }
        } catch (Exception ignored) {
        } finally {
            try {
                if (c != null) c.close();
            } catch (Exception ignored) {
            }
        }
        return DeskMedia.uriSize(this, uri);
    }
}
