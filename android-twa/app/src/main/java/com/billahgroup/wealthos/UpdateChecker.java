package com.billahgroup.wealthos;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.ProgressDialog;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/**
 * Auto updater for the direct-download APK.
 *
 * Checks latest.json on every cold start, and again on resume once the last
 * successful check is 15 minutes old. Nothing about a release is persisted, so
 * the versionCode, URL and SHA-256 always come from the same fresh manifest.
 * "Later" hides that version until the app process restarts.
 */
final class UpdateChecker {

    private static final long CHECK_INTERVAL_MS = 15L * 60 * 1000;

    // Main-thread state only.
    private static long lastCheckMs;
    private static long dismissedCode;
    private static boolean busy;
    private static boolean manual;
    private static File awaitingPermission;

    private UpdateChecker() {}

    /** Settings button: ignore the interval and "Later", and report the result. */
    static void checkNow(Activity activity) {
        lastCheckMs = 0;
        dismissedCode = 0;
        manual = true;
        onResume(activity);
    }

    static void onResume(Activity activity) {
        if (awaitingPermission != null) {
            File apk = awaitingPermission;
            awaitingPermission = null;
            if (canInstall(activity)) install(activity, apk);
            return;
        }
        if (busy) return;
        if (lastCheckMs != 0
                && SystemClock.elapsedRealtime() - lastCheckMs < CHECK_INTERVAL_MS) {
            return;
        }
        busy = true;
        new Thread(() -> {
            JSONObject manifest = fetchManifest();
            activity.runOnUiThread(() -> {
                busy = false;
                boolean asked = manual;
                manual = false;
                if (asked && (manifest == null
                        || manifest.optLong("versionCode", 0) <= currentVersionCode(activity))) {
                    Toast.makeText(activity, manifest == null ? "Could not check for updates"
                            : "You have the latest version", Toast.LENGTH_LONG).show();
                }
                // A failed fetch is not recorded, so the next resume retries.
                if (manifest == null || activity.isFinishing()
                        || activity.isDestroyed()) {
                    return;
                }
                lastCheckMs = SystemClock.elapsedRealtime();
                long code = manifest.optLong("versionCode", 0);
                String apkUrl = manifest.optString("apkUrl", "");
                String sha256 = manifest.optString("sha256", "");
                if (code > currentVersionCode(activity) && code != dismissedCode
                        && isTrustedHttps(apkUrl) && sha256.length() == 64) {
                    prompt(activity, code,
                            manifest.optString("versionName", ""), apkUrl, sha256);
                }
            });
        }).start();
    }

    private static long currentVersionCode(Context context) {
        try {
            PackageInfo info = context.getPackageManager()
                    .getPackageInfo(context.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28
                    ? info.getLongVersionCode() : info.versionCode;
        } catch (Exception e) {
            return Long.MAX_VALUE; // never offer an update we cannot compare
        }
    }

    private static boolean isTrustedHttps(String url) {
        try {
            URL u = new URL(url);
            String host = u.getHost();
            return "https".equals(u.getProtocol())
                    && (host.equals("github.com")
                        || host.endsWith(".githubusercontent.com"));
        } catch (Exception e) {
            return false;
        }
    }

    private static JSONObject fetchManifest() {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(
                    BuildConfig.UPDATE_MANIFEST_URL
                    + "?t=" + System.currentTimeMillis()).openConnection();
            conn.setUseCaches(false);
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);
            conn.setRequestProperty("User-Agent", "WealthOS-Android");
            if (conn.getResponseCode() != 200) return null;
            StringBuilder body = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(
                    new InputStreamReader(conn.getInputStream(),
                            StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) body.append(line);
            }
            return new JSONObject(body.toString());
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static void prompt(Activity activity, long code, String versionName,
                               String apkUrl, String sha256) {
        busy = true;
        new AlertDialog.Builder(activity)
                .setTitle(R.string.update_title)
                .setMessage(activity.getString(R.string.update_message,
                        versionName))
                .setCancelable(false)
                .setPositiveButton(R.string.update_now,
                        (d, w) -> download(activity, apkUrl, sha256))
                .setNegativeButton(R.string.update_later, (d, w) -> {
                    dismissedCode = code;
                    busy = false;
                })
                .show();
    }

    private static void download(Activity activity, String apkUrl, String sha256) {
        ProgressDialog progress = new ProgressDialog(activity);
        progress.setMessage(activity.getString(R.string.update_downloading));
        progress.setProgressStyle(ProgressDialog.STYLE_HORIZONTAL);
        progress.setCancelable(false);
        progress.show();
        new Thread(() -> {
            File apk = downloadApk(activity, apkUrl, sha256, progress);
            activity.runOnUiThread(() -> {
                busy = false;
                if (activity.isFinishing() || activity.isDestroyed()) return;
                progress.dismiss();
                if (apk == null) {
                    lastCheckMs = 0;
                    Toast.makeText(activity, R.string.update_failed,
                            Toast.LENGTH_LONG).show();
                } else {
                    install(activity, apk);
                }
            });
        }).start();
    }

    /** Streams to a .part file, verifies SHA-256, then renames. Null on any failure. */
    private static File downloadApk(Activity activity, String apkUrl,
                                    String sha256, ProgressDialog progress) {
        HttpURLConnection conn = null;
        try {
            File dir = new File(activity.getCacheDir(), "updates");
            if (!dir.exists() && !dir.mkdirs()) return null;
            File part = new File(dir, "wealth-os.apk.part");
            File apk = new File(dir, "wealth-os.apk");
            conn = (HttpURLConnection) new URL(apkUrl).openConnection();
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "WealthOS-Android");
            if (conn.getResponseCode() != 200) return null;
            long total = conn.getContentLengthLong();
            long done = 0;
            byte[] buffer = new byte[64 * 1024];
            try (InputStream in = conn.getInputStream();
                 FileOutputStream out = new FileOutputStream(part)) {
                int read;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                    done += read;
                    if (total > 0) {
                        int percent = (int) (done * 100 / total);
                        activity.runOnUiThread(
                                () -> progress.setProgress(percent));
                    }
                }
            }
            if (!sha256.equalsIgnoreCase(sha256Hex(part))) {
                part.delete();
                return null;
            }
            if (apk.exists()) apk.delete();
            return part.renameTo(apk) ? apk : null;
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String sha256Hex(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] buffer = new byte[64 * 1024];
        try (InputStream in = new FileInputStream(file)) {
            int read;
            while ((read = in.read(buffer)) != -1) {
                digest.update(buffer, 0, read);
            }
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : digest.digest()) hex.append(String.format("%02x", b));
        return hex.toString();
    }

    private static boolean canInstall(Activity activity) {
        return Build.VERSION.SDK_INT < 26
                || activity.getPackageManager().canRequestPackageInstalls();
    }

    private static void install(Activity activity, File apk) {
        if (!canInstall(activity)) {
            awaitingPermission = apk;
            Toast.makeText(activity, R.string.update_allow_install,
                    Toast.LENGTH_LONG).show();
            activity.startActivity(new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.getPackageName())));
            return;
        }
        Uri uri = FileProvider.getUriForFile(activity,
                activity.getPackageName() + ".fileprovider", apk);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri,
                "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_ACTIVITY_NEW_TASK);
        activity.startActivity(intent);
    }
}
