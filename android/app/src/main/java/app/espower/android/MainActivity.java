package app.espower.android;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import androidx.work.*;
import org.json.JSONObject;
import java.util.Collections;
import java.util.concurrent.TimeUnit;

public class MainActivity extends Activity {
    static final String ORIGIN=BuildConfig.WEB_ORIGIN;
    private WebView web;
    static SessionStore session;
    static synchronized SessionStore getSession(android.content.Context context){if(session==null)session=new SessionStore(context.getApplicationContext());return session;}
    private String startUrl(){String route=getIntent().getStringExtra("route");return ORIGIN+"/"+("metricas".equals(route)?"#metricas":"ajustes".equals(route)?"#ajustes":"#control");}
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);getSession(this);
        androidx.core.view.WindowCompat.setDecorFitsSystemWindows(getWindow(),false);
        getWindow().setStatusBarColor(Color.parseColor("#0d0f12"));getWindow().setNavigationBarColor(Color.parseColor("#0d0f12"));
        android.widget.FrameLayout container=new android.widget.FrameLayout(this);
        container.setBackgroundColor(Color.parseColor("#0d0f12"));
        web=new WebView(this);web.setId(android.R.id.custom);
        container.addView(web,new android.widget.FrameLayout.LayoutParams(-1,-1));
        setContentView(container);
        // Resize the actual WebView viewport, rather than padding its rendered content.
        androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(container,(view,insets)->{
            androidx.core.graphics.Insets bars=insets.getInsets(androidx.core.view.WindowInsetsCompat.Type.systemBars()|androidx.core.view.WindowInsetsCompat.Type.displayCutout()|androidx.core.view.WindowInsetsCompat.Type.ime());
            view.setPadding(bars.left,bars.top,bars.right,bars.bottom);
            return androidx.core.view.WindowInsetsCompat.CONSUMED;
        });
        androidx.core.view.ViewCompat.requestApplyInsets(container);
        web.getSettings().setJavaScriptEnabled(true);web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
                if(!request.isForMainFrame())return false;
                Uri uri=request.getUrl();if("https".equals(uri.getScheme())&&Uri.parse(ORIGIN).getHost().equals(uri.getHost()))return false;
                if("https".equals(uri.getScheme())){try{startActivity(new Intent(Intent.ACTION_VIEW,uri));}catch(Exception ignored){}}
                return true;
            }
            @Override public void onPageFinished(WebView view,String url){if(url.startsWith(ORIGIN+"/"))view.evaluateJavascript("window.dispatchEvent(new Event('espower-native-ready'))",null);}
        });
        if(WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web,"ESPowerAndroid",Collections.singleton(ORIGIN),(view,message,source,mainFrame,reply)->{
                if(!mainFrame||!"https".equals(source.getScheme())||!Uri.parse(ORIGIN).getHost().equals(source.getHost()))return;
                try {
                    JSONObject data=new JSONObject(message.getData());String type=data.optString("type");
                    if("session".equals(type)) {
                        String uid=data.getString("uid"),token=data.getString("refreshToken");
                        if(!uid.matches("[A-Za-z0-9_-]{1,128}")||token.isEmpty())return;
                        session.set(uid,token);schedule();
                    } else if("logout".equals(type)) {
                        session.clear();WorkManager.getInstance(this).cancelUniqueWork("energy-monitor");
                        WorkManager.getInstance(this).cancelUniqueWork("energy-now");
                        getSharedPreferences("alerts",MODE_PRIVATE).edit().clear().apply();
                        getSystemService(NotificationManager.class).cancelAll();
                    } else if("testNotification".equals(type)) {
                        AlertWorker.show(this,"Prueba ESPower","Las notificaciones de Android están activas.","control",100);
                    }
                }catch(Exception e){Toast.makeText(this,"No se pudo sincronizar la sesión de avisos.",Toast.LENGTH_SHORT).show();}
            });
        } else Toast.makeText(this,"Actualiza Android System WebView para activar los avisos.",Toast.LENGTH_LONG).show();
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},10);
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,()->{if(web.canGoBack())web.goBack();else finish();});
        web.loadUrl(startUrl());
    }
    private void schedule(){
        Constraints constraints=new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
        WorkManager manager=WorkManager.getInstance(this);
        manager.enqueueUniquePeriodicWork("energy-monitor",ExistingPeriodicWorkPolicy.KEEP,new PeriodicWorkRequest.Builder(AlertWorker.class,15,TimeUnit.MINUTES).setConstraints(constraints).build());
        manager.enqueueUniqueWork("energy-now",ExistingWorkPolicy.KEEP,new OneTimeWorkRequest.Builder(AlertWorker.class).setConstraints(constraints).build());
    }
    @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] results){super.onRequestPermissionsResult(requestCode,permissions,results);if(requestCode==10&&results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED){try{if(session.get()!=null)schedule();}catch(Exception ignored){}}}
    @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);web.loadUrl(startUrl());}
    @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
    @Override protected void onDestroy(){web.destroy();super.onDestroy();}
}
