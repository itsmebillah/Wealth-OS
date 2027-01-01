package com.billahgroup.wealthos;
import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
public class MainActivity extends Activity {
 private WebView web;
 private boolean launched;
 @Override protected void onCreate(Bundle s){super.onCreate(s);
  web=new WebView(this); setContentView(web);
  WebSettings w=web.getSettings(); w.setJavaScriptEnabled(true); w.setDomStorageEnabled(true); w.setDatabaseEnabled(true);
  web.setWebViewClient(new WebViewClient());
  if(BuildConfig.UPDATE_ENABLED && !installedFromPlay()) UpdateChecker.check(this,this::load); else load();
 }
 private boolean installedFromPlay(){try{String i=android.os.Build.VERSION.SDK_INT>=30?getPackageManager().getInstallSourceInfo(getPackageName()).getInstallingPackageName():getPackageManager().getInstallerPackageName(getPackageName());return "com.android.vending".equals(i);}catch(Exception e){return false;}}
 private void load(){if(launched)return;launched=true;web.loadUrl(getString(R.string.launch_url));}
 @Override public void onBackPressed(){if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}
}
