package com.billahgroup.wealthos;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.OutputStream;

public class MainActivity extends Activity {
 private static final int PICK_FILE = 1, SAVE_FILE = 2;
 // WebView cannot save blob: downloads, so hand their bytes to the app.
 private static final String DOWNLOAD_HOOK =
  "(function(){if(window.__dl)return;window.__dl=1;var c=HTMLAnchorElement.prototype.click;"
  + "HTMLAnchorElement.prototype.click=function(){"
  + "if(!this.download||this.href.indexOf('blob:')!==0)return c.call(this);var n=this.download;"
  + "fetch(this.href).then(function(r){return r.blob()}).then(function(b){var f=new FileReader();"
  + "f.onload=function(){AndroidFiles.save(n,b.type,f.result.split(',')[1]||'')};f.readAsDataURL(b)})}})()";

 private WebView web;
 private ValueCallback<Uri[]> fileCallback;
 private byte[] pendingSave;

 @Override protected void onCreate(Bundle s){super.onCreate(s);
  web=new WebView(this);
  android.widget.FrameLayout root=new android.widget.FrameLayout(this); root.setBackgroundColor(0xFF1E293B); root.addView(web); setContentView(root);
  // Android 15+ draws behind the system bars: pad the page clear of them and the keyboard.
  if(android.os.Build.VERSION.SDK_INT>=35)root.setOnApplyWindowInsetsListener((v,insets)->{
   android.graphics.Insets b=insets.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout()|android.view.WindowInsets.Type.ime());
   v.setPadding(b.left,b.top,b.right,b.bottom); return android.view.WindowInsets.CONSUMED;});

  WebSettings w=web.getSettings(); w.setJavaScriptEnabled(true); w.setDomStorageEnabled(true); w.setDatabaseEnabled(true);
  web.addJavascriptInterface(new Files(),"AndroidFiles");
  web.addJavascriptInterface(new AppBridge(),"AndroidApp");
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
    Uri url=request.getUrl();
    if(Uri.parse(getString(R.string.launch_url)).getHost().equals(url.getHost()))return false;
    try{startActivity(new Intent(Intent.ACTION_VIEW,url));}catch(Exception e){toast("No app can open this link");}
    return true;
   }
   @Override public void onPageFinished(WebView view,String url){view.evaluateJavascript(DOWNLOAD_HOOK,null);}
  });
  web.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params){
    if(fileCallback!=null)fileCallback.onReceiveValue(null);
    fileCallback=callback;
    try{startActivityForResult(params.createIntent(),PICK_FILE);}
    catch(Exception e){fileCallback=null;toast("No file picker found");return false;}
    return true;
   }
  });
  load();
 }

 private class AppBridge {
  @JavascriptInterface public boolean canUpdate(){return BuildConfig.UPDATE_ENABLED && !installedFromPlay();}
  @JavascriptInterface public void checkUpdate(){runOnUiThread(()->{if(canUpdate())UpdateChecker.checkNow(MainActivity.this);});}
 }

 private class Files {
  @JavascriptInterface public void save(String name,String mime,String base64){
   runOnUiThread(()->{
    try{
     pendingSave=Base64.decode(base64,Base64.DEFAULT);
     startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
      .addCategory(Intent.CATEGORY_OPENABLE)
      .setType(mime==null||mime.isEmpty()?"application/octet-stream":mime.split(";")[0])
      .putExtra(Intent.EXTRA_TITLE,name),SAVE_FILE);
    }catch(Exception e){toast("Could not save the file");}
   });
  }
 }

 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request==PICK_FILE&&fileCallback!=null){
   fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));
   fileCallback=null;
  }else if(request==SAVE_FILE){
   if(result==RESULT_OK&&data!=null&&pendingSave!=null){
    try(OutputStream out=getContentResolver().openOutputStream(data.getData())){out.write(pendingSave);toast("Saved");}
    catch(Exception e){toast("Could not save the file");}
   }
   pendingSave=null;
  }
 }

 private void toast(String message){Toast.makeText(this,message,Toast.LENGTH_SHORT).show();}
 @Override protected void onResume(){super.onResume();if(BuildConfig.UPDATE_ENABLED && !installedFromPlay())UpdateChecker.onResume(this);}
 private boolean installedFromPlay(){try{String i=android.os.Build.VERSION.SDK_INT>=30?getPackageManager().getInstallSourceInfo(getPackageName()).getInstallingPackageName():getPackageManager().getInstallerPackageName(getPackageName());return "com.android.vending".equals(i);}catch(Exception e){return false;}}
 private void load(){web.loadUrl(getString(R.string.launch_url));}
 @Override public void onBackPressed(){if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}
}
