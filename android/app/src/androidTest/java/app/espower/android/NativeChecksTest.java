package app.espower.android;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;
import androidx.test.core.app.ActivityScenario;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
@RunWith(AndroidJUnit4.class)
public class NativeChecksTest {
    @Test public void encryptedSessionAndLogout() throws Exception {
        Context context=InstrumentationRegistry.getInstrumentation().getTargetContext();
        SessionStore store=MainActivity.getSession(context);store.clear();
        store.set("test-owner","test-refresh-secret");
        assertEquals("test-owner",store.get().getString("uid"));
        String generation=store.get().getString("generation");
        assertFalse(context.getSharedPreferences("session",Context.MODE_PRIVATE).getAll().toString().contains("test-refresh-secret"));
        store.refresh("wrong-generation","wrong-token");assertEquals("test-refresh-secret",store.get().getString("refreshToken"));
        store.refresh(generation,"updated-token");assertEquals("updated-token",store.get().getString("refreshToken"));
        store.clear();assertNull(store.get());assertFalse(store.matches(generation));
    }
    @Test public void systemNotificationIsPosted() throws Exception {
        Context context=InstrumentationRegistry.getInstrumentation().getTargetContext();
        if(Build.VERSION.SDK_INT>=33)InstrumentationRegistry.getInstrumentation().getUiAutomation().grantRuntimePermission(context.getPackageName(),android.Manifest.permission.POST_NOTIFICATIONS);
        AlertWorker.show(context,"Prueba ESPower","Aviso nativo desde el emulador.","control",100);
        NotificationManager manager=context.getSystemService(NotificationManager.class);
        for(int attempt=0;attempt<20&&manager.getActiveNotifications().length==0;attempt++)Thread.sleep(100);
        assertTrue(manager.getActiveNotifications().length>0);
        assertEquals("Prueba ESPower",manager.getActiveNotifications()[0].getNotification().extras.getString(android.app.Notification.EXTRA_TITLE));
        manager.cancelAll();
    }
    @Test public void publishedWebViewAndOriginBridge() throws Exception {
        Context context=InstrumentationRegistry.getInstrumentation().getTargetContext();
        if(Build.VERSION.SDK_INT>=33)InstrumentationRegistry.getInstrumentation().getUiAutomation().grantRuntimePermission(context.getPackageName(),android.Manifest.permission.POST_NOTIFICATIONS);
        try(ActivityScenario<MainActivity> scenario=ActivityScenario.launch(MainActivity.class)) {
            boolean loaded=false;
            for(int attempt=0;attempt<40&&!loaded;attempt++) {
                CountDownLatch latch=new CountDownLatch(1);java.util.concurrent.atomic.AtomicBoolean result=new java.util.concurrent.atomic.AtomicBoolean(false);
                scenario.onActivity(activity->{android.view.ViewGroup content=activity.findViewById(android.R.id.content);android.webkit.WebView web=(android.webkit.WebView)activity.findViewById(android.R.id.custom);web.evaluateJavascript("Boolean(window.ESPowerAndroid && document.body && document.body.innerText.includes('Iniciar sesión'))",value->{result.set("true".equals(value));latch.countDown();});});
                assertTrue(latch.await(5,TimeUnit.SECONDS));loaded=result.get();if(!loaded)Thread.sleep(1000);
            }
            assertTrue("La web publicada y el puente nativo deben cargar",loaded);
            scenario.onActivity(activity->{
                android.webkit.WebView web=activity.findViewById(android.R.id.custom);
                android.view.ViewGroup parent=(android.view.ViewGroup)web.getParent();
                assertTrue("Espacio para la barra superior",parent.getPaddingTop()>0);
                assertTrue("Espacio para la navegación Android",parent.getPaddingBottom()>0);
                assertEquals("El viewport excluye las barras del sistema",parent.getHeight()-parent.getPaddingTop()-parent.getPaddingBottom(),web.getHeight());
            });
            CountDownLatch sent=new CountDownLatch(1);
            scenario.onActivity(activity->{android.view.ViewGroup content=activity.findViewById(android.R.id.content);((android.webkit.WebView)activity.findViewById(android.R.id.custom)).evaluateJavascript("window.ESPowerAndroid.postMessage(JSON.stringify({type:'testNotification'}))",value->sent.countDown());});
            assertTrue(sent.await(5,TimeUnit.SECONDS));Thread.sleep(1000);
            NotificationManager manager=context.getSystemService(NotificationManager.class);
            assertTrue("El mensaje de la WebView debe producir un aviso nativo",manager.getActiveNotifications().length>0);manager.cancelAll();
        }
    }
}
