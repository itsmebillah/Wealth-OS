package com.billahgroup.wealthos;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * Launcher entry point. In the direct flavour it checks for an app update
 * first (Headquarter-style, from the very first install) and only then opens
 * the Trusted Web Activity. In the play flavour it opens the TWA at once;
 * Play handles updates there.
 */
public class MainActivity extends Activity {

    private boolean launched;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (BuildConfig.UPDATE_ENABLED && !installedFromPlay()) {
            // Shows the update dialog when a newer release exists; the
            // callback opens the app either way (also on "Later"/failure).
            UpdateChecker.check(this, this::launchTwa);
        } else {
            launchTwa();
        }
    }

    private boolean installedFromPlay() {
        try {
            String installer;
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                installer = getPackageManager()
                        .getInstallSourceInfo(getPackageName())
                        .getInstallingPackageName();
            } else {
                installer = getPackageManager()
                        .getInstallerPackageName(getPackageName());
            }
            return "com.android.vending".equals(installer);
        } catch (Exception e) {
            return false;
        }
    }

    private void launchTwa() {
        if (launched || isFinishing()) return;
        launched = true;
        startActivity(new Intent(this, LauncherActivity.class));
        finish();
    }
}
