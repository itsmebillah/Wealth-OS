package com.billahgroup.wealthos;
import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
public class MainActivity extends Activity {
 private WebView web;
 @Override protected void onCreate(Bundle s){super.onCreate(s);
  web=new WebView(this); 
  android.widget.FrameLayout root=new android.widget.FrameLayout(this); root.setBackgroundColor(0xFF1E293B); root.addView(web); setContentView(root);
  // Android 15+ draws behind the system bars: pad the page clear of them and the keyboard.
  if(android.os.Build.VERSION.SDK_INT>=35)root.setOnApplyWindowInsetsListener((v,insets)->{
   android.graphics.Insets b=insets.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout()|android.view.WindowInsets.Type.ime());
   v.setPadding(b.left,b.top,b.right,b.bottom); return android.view.WindowInsets.CONSUMED;});
 
  WebSettings w=web.getSettings(); w.setJavaScriptEnabled(true); w.setDomStorageEnabled(true); w.setDatabaseEnabled(true);
  web.setWebViewClient(new WebViewClient());
  load();
 }
 @Override protected void onResume(){super.onResume();if(BuildConfig.UPDATE_ENABLED && !installedFromPlay())UpdateChecker.onResume(this);}
 private boolean installedFromPlay(){try{String i=android.os.Build.VERSION.SDK_INT>=30?getPackageManager().getInstallSourceInfo(getPackageName()).getInstallingPackageName():getPackageManager().getInstallerPackageName(getPackageName());return "com.android.vending".equals(i);}catch(Exception e){return false;}}
 private void load(){web.loadUrl(getString(R.string.launch_url));}
 @Override public void onBackPressed(){if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}
}
