package com.btmmhack.adrwidget;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Tiny file provider for the AI Desk CAMERA tile (v3.56): the camera app writes one photo
 * into the app cache folder cache/desk/. No AndroidX needed. The provider is not exported;
 * the capture activity grants read / write URI permission for that one file only.
 */
public class DeskFileProvider extends ContentProvider {
    static final String AUTHORITY = "com.btmmhack.adrwidget.deskfiles";
    private static final String DIR = "desk";

    static File deskDir(Context c) {
        File d = new File(c.getCacheDir(), DIR);
        if (!d.exists()) d.mkdirs();
        return d;
    }

    /** content://com.btmmhack.adrwidget.deskfiles/desk/&lt;file name&gt; for a file in cache/desk. */
    static Uri uriFor(Context c, File f) {
        return new Uri.Builder().scheme("content").authority(AUTHORITY).appendPath(DIR).appendPath(f.getName()).build();
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    private static File fileFor(Context c, Uri uri) {
        String name = uri == null ? null : uri.getLastPathSegment();
        if (name == null || name.length() == 0 || name.indexOf('/') >= 0 || name.indexOf('\\') >= 0 || name.contains("..")) {
            return null;
        }
        return new File(deskDir(c), name);
    }

    @Override
    public String getType(Uri uri) {
        return "image/jpeg";
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        Context c = getContext();
        if (c == null) throw new FileNotFoundException("no context");
        File f = fileFor(c, uri);
        if (f == null) throw new FileNotFoundException("bad file name");
        String m = mode == null || mode.length() == 0 ? "r" : mode;
        try {
            if (!f.exists()) {
                if (m.indexOf('w') >= 0) f.createNewFile();
                else throw new FileNotFoundException("no file " + f.getName());
            }
            return ParcelFileDescriptor.open(f, ParcelFileDescriptor.parseMode(m));
        } catch (FileNotFoundException e) {
            throw e;
        } catch (Exception e) {
            throw new FileNotFoundException("cannot open " + f.getName());
        }
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        String[] cols = projection != null && projection.length > 0
                ? projection
                : new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE };
        MatrixCursor cur = new MatrixCursor(cols);
        Context c = getContext();
        File f = c == null ? null : fileFor(c, uri);
        if (f != null) {
            Object[] row = new Object[cols.length];
            for (int i = 0; i < cols.length; i++) {
                if (OpenableColumns.DISPLAY_NAME.equals(cols[i])) row[i] = f.getName();
                else if (OpenableColumns.SIZE.equals(cols[i])) row[i] = f.length();
                else row[i] = null;
            }
            cur.addRow(row);
        }
        return cur;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        return 0;
    }
}
