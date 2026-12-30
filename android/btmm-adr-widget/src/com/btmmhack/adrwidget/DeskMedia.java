package com.btmmhack.adrwidget;

import android.content.Context;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.ExifInterface;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.util.DisplayMetrics;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.ByteBuffer;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Picture, file and screen-capture helpers for AI Desk Build 2 (v3.55). All pictures are
 * downscaled to at most 1280 px on the long side and saved as JPEG (quality 85) in the
 * app cache folder cache/desk/ until the preview closes. Nothing here is uploaded by
 * itself; DeskPreviewActivity sends it when the user taps SEND.
 */
final class DeskMedia {
    static final int MAX_PX = 1280;
    static final int JPEG_QUALITY = 85;
    static final long MAX_FILE = 6L * 1024L * 1024L;
    private static final AtomicLong SEQ = new AtomicLong(1);

    private DeskMedia() {}

    private static String stamp() {
        return System.currentTimeMillis() + "-" + SEQ.getAndIncrement() + "-";
    }

    /** A new temp file in cache/desk with a safe name. */
    static File newTemp(Context c, String name) {
        return new File(DeskFileProvider.deskDir(c), stamp() + DeskSettings.cleanName(name));
    }

    /** Delete a cached input file (only files inside cache/desk). */
    static void deleteTemp(Context c, String path) {
        if (c == null || path == null || path.length() == 0) return;
        try {
            File f = new File(path);
            File dir = DeskFileProvider.deskDir(c).getCanonicalFile();
            File target = f.getCanonicalFile();
            if (target.getParentFile() != null && target.getParentFile().equals(dir)) target.delete();
        } catch (Exception ignored) {
        }
    }

    /** Delete cached inputs older than 24 h (left behind by a crash or a killed process). */
    static void cleanOld(Context c) {
        if (c == null) return;
        try {
            File dir = DeskFileProvider.deskDir(c);
            File[] fs = dir.listFiles();
            if (fs == null) return;
            long cutoff = System.currentTimeMillis() - 24L * 60L * 60L * 1000L;
            for (File f : fs) {
                if (f.isFile() && f.lastModified() < cutoff) f.delete();
            }
        } catch (Exception ignored) {
        }
    }

    /** Downscale a bitmap to at most maxDim on the long side. */
    static Bitmap scale(Bitmap src, int maxDim) {
        if (src == null) return null;
        int w = src.getWidth();
        int h = src.getHeight();
        int longSide = Math.max(w, h);
        if (longSide <= maxDim) return src;
        float k = (float) maxDim / (float) longSide;
        int nw = Math.max(1, Math.round(w * k));
        int nh = Math.max(1, Math.round(h * k));
        Bitmap out = Bitmap.createScaledBitmap(src, nw, nh, true);
        if (out != src) src.recycle();
        return out;
    }

    /** Rotate a bitmap by the EXIF orientation of its file (camera photos). */
    static Bitmap rotateFromExif(Bitmap bmp, File f) {
        if (bmp == null || f == null) return bmp;
        try {
            ExifInterface ex = new ExifInterface(f.getAbsolutePath());
            int o = ex.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
            int deg = 0;
            if (o == ExifInterface.ORIENTATION_ROTATE_90) deg = 90;
            else if (o == ExifInterface.ORIENTATION_ROTATE_180) deg = 180;
            else if (o == ExifInterface.ORIENTATION_ROTATE_270) deg = 270;
            if (deg == 0) return bmp;
            Matrix m = new Matrix();
            m.postRotate(deg);
            Bitmap out = Bitmap.createBitmap(bmp, 0, 0, bmp.getWidth(), bmp.getHeight(), m, true);
            if (out != bmp) bmp.recycle();
            return out;
        } catch (Exception e) {
            return bmp;
        }
    }

    /** Decode a picture file, apply EXIF rotation and downscale to MAX_PX. Null when it is not a picture. */
    static Bitmap decodeScaled(File f, int maxDim) {
        if (f == null || !f.exists()) return null;
        try {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(f.getAbsolutePath(), o);
            if (o.outWidth <= 0 || o.outHeight <= 0) return null;
            int sample = 1;
            while (Math.max(o.outWidth / sample, o.outHeight / sample) > maxDim * 2) sample *= 2;
            BitmapFactory.Options d = new BitmapFactory.Options();
            d.inSampleSize = sample;
            d.inPreferredConfig = Bitmap.Config.ARGB_8888;
            Bitmap bmp = BitmapFactory.decodeFile(f.getAbsolutePath(), d);
            if (bmp == null) return null;
            bmp = rotateFromExif(bmp, f);
            return scale(bmp, maxDim);
        } catch (Throwable t) {
            return null;
        }
    }

    /** Compress a bitmap to a JPEG file in cache/desk (long side at most maxDim, quality 85). */
    static File saveJpeg(Context c, Bitmap bmp, String name) throws IOException {
        Bitmap s = scale(bmp, MAX_PX);
        File out = newTemp(c, name.endsWith(".jpg") || name.endsWith(".jpeg") ? name : name + ".jpg");
        FileOutputStream fos = null;
        boolean ok = false;
        try {
            fos = new FileOutputStream(out);
            if (!s.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, fos)) throw new IOException("JPEG encode failed");
            fos.flush();
            ok = true;
        } finally {
            try {
                if (fos != null) fos.close();
            } catch (Exception ignored) {
            }
            if (s != null) s.recycle();
            if (!ok) out.delete();
        }
        return out;
    }

    /**
     * Copy a content URI to a temp file under cache/desk. Throws IOException with a short
     * user text when the file is larger than maxBytes or cannot be read.
     */
    static File copyUri(Context c, Uri uri, String name, long maxBytes) throws IOException {
        if (uri == null) throw new IOException("No file picked.");
        InputStream in = null;
        FileOutputStream out = null;
        File tmp = newTemp(c, name);
        try {
            in = c.getContentResolver().openInputStream(uri);
            if (in == null) throw new IOException("Cannot open the file.");
            out = new FileOutputStream(tmp);
            byte[] buf = new byte[16384];
            long total = 0;
            int n;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > maxBytes) throw new IOException(maxBytes <= MAX_FILE ? "File is larger than 6 MB." : "File is too large.");
                out.write(buf, 0, n);
            }
            out.flush();
            if (total == 0) throw new IOException("The file is empty.");
            return tmp;
        } catch (IOException e) {
            try {
                if (out != null) out.close();
            } catch (Exception ignored) {
            }
            out = null;
            tmp.delete();
            throw e;
        } catch (Exception e) {
            tmp.delete();
            throw new IOException("Cannot read the file.");
        } finally {
            try {
                if (in != null) in.close();
            } catch (Exception ignored) {
            }
            try {
                if (out != null) out.close();
            } catch (Exception ignored) {
            }
        }
    }

    /** Raw size of a content URI when the picker reports it, or -1. */
    static long uriSize(Context c, Uri uri) {
        AssetFileDescriptor fd = null;
        try {
            fd = c.getContentResolver().openAssetFileDescriptor(uri, "r");
            return fd == null ? -1 : fd.getLength();
        } catch (Exception e) {
            return -1;
        } finally {
            try {
                if (fd != null) fd.close();
            } catch (Exception ignored) {
            }
        }
    }

    /** First maxChars characters of a text / CSV file (UTF-8) for the preview card. */
    static String readTextHead(File f, int maxChars) {
        if (f == null || !f.exists()) return "";
        InputStreamReader r = null;
        try {
            r = new InputStreamReader(new FileInputStream(f), "UTF-8");
            char[] buf = new char[2048];
            StringBuilder sb = new StringBuilder();
            int n;
            while ((n = r.read(buf)) > 0 && sb.length() < maxChars) {
                sb.append(buf, 0, Math.min(n, maxChars - sb.length()));
            }
            return sb.toString();
        } catch (Exception e) {
            return "";
        } finally {
            try {
                if (r != null) r.close();
            } catch (Exception ignored) {
            }
        }
    }

    /** Read a cached file and return base64 (no line wraps). Throws IOException when it is over 6 MB. */
    static String fileBase64(File f) throws IOException {
        if (f == null || !f.exists()) throw new IOException("The file is gone.");
        long len = f.length();
        if (len <= 0) throw new IOException("The file is empty.");
        if (len > MAX_FILE) throw new IOException("File is larger than 6 MB.");
        FileInputStream in = null;
        try {
            in = new FileInputStream(f);
            ByteArrayOutputStream bos = new ByteArrayOutputStream((int) len);
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            return Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
        } finally {
            try {
                if (in != null) in.close();
            } catch (Exception ignored) {
            }
        }
    }

    /**
     * One screen picture from a MediaProjection consent result (resultCode + data from the
     * Android screen prompt). Runs on a worker thread. Needs the service already in the
     * foreground with the mediaProjection type (Android 14+). Returns a JPEG file in
     * cache/desk (max 1280 px) or null. The MediaProjection is stopped before return.
     */
    static File captureScreen(Context ctx, int resultCode, Intent data) {
        if (ctx == null || data == null) return null;
        MediaProjection mp = null;
        VirtualDisplay vd = null;
        ImageReader reader = null;
        try {
            MediaProjectionManager mpm = (MediaProjectionManager) ctx.getSystemService(Context.MEDIA_PROJECTION_SERVICE);
            if (mpm == null) return null;
            mp = mpm.getMediaProjection(resultCode, data);
            if (mp == null) return null;
            DisplayMetrics dm = ctx.getResources().getDisplayMetrics();
            int w = Math.max(1, dm.widthPixels);
            int h = Math.max(1, dm.heightPixels);
            int dpi = Math.max(1, dm.densityDpi);
            reader = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 2);
            mp.registerCallback(new MediaProjection.Callback() {
            }, new Handler(Looper.getMainLooper()));
            vd = mp.createVirtualDisplay("ai-desk-screen", w, h, dpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, reader.getSurface(), null, new Handler(Looper.getMainLooper()));
            Image img = null;
            for (int i = 0; i < 16 && img == null; i++) {
                Thread.sleep(i == 0 ? 350 : 100);
                try {
                    img = reader.acquireLatestImage();
                } catch (Exception ignored) {
                }
            }
            if (img == null) return null;
            Bitmap bmp;
            try {
                Image.Plane plane = img.getPlanes()[0];
                ByteBuffer buf = plane.getBuffer();
                int pixelStride = plane.getPixelStride();
                int rowStride = plane.getRowStride();
                int rowPadding = Math.max(0, rowStride - pixelStride * w);
                int paddedW = w + (pixelStride > 0 ? rowPadding / pixelStride : 0);
                Bitmap padded = Bitmap.createBitmap(paddedW, h, Bitmap.Config.ARGB_8888);
                padded.copyPixelsFromBuffer(buf);
                bmp = Bitmap.createBitmap(padded, 0, 0, w, h);
                if (bmp != padded) padded.recycle();
            } finally {
                try {
                    img.close();
                } catch (Exception ignored) {
                }
            }
            return saveJpeg(ctx, bmp, "screen.jpg");
        } catch (Throwable t) {
            return null;
        } finally {
            try {
                if (vd != null) vd.release();
            } catch (Exception ignored) {
            }
            try {
                if (reader != null) reader.close();
            } catch (Exception ignored) {
            }
            try {
                if (mp != null) mp.stop();
            } catch (Exception ignored) {
            }
        }
    }
}
