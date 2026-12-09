package app.espower.android;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import org.json.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;

public class AlertWorker extends Worker {
    private static final String API_KEY=BuildConfig.FIREBASE_API_KEY;
    private static final String DATABASE=BuildConfig.FIREBASE_DATABASE_URL;
    private static final String CHANNEL="energy-alerts";
    private final Context context;
    public AlertWorker(@NonNull Context context,@NonNull WorkerParameters params){super(context,params);this.context=context;}
    static void show(Context context,String title,String body,String route,int id){
        if(Build.VERSION.SDK_INT>=33&&context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return;
        NotificationManager manager=context.getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL,"Alertas de energía",NotificationManager.IMPORTANCE_DEFAULT));
        Intent intent=new Intent(context,MainActivity.class).putExtra("route",route).setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pending=PendingIntent.getActivity(context,id,intent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        manager.notify(id,new NotificationCompat.Builder(context,CHANNEL).setSmallIcon(R.drawable.ic_notification).setContentTitle(title).setContentText(body).setStyle(new NotificationCompat.BigTextStyle().bigText(body)).setContentIntent(pending).setAutoCancel(true).build());
    }
    private JSONObject request(String url,String body) throws Exception {
        HttpURLConnection connection=(HttpURLConnection)new URL(url).openConnection();
        connection.setConnectTimeout(15000);connection.setReadTimeout(15000);
        try {
            if(body!=null){connection.setRequestMethod("POST");connection.setDoOutput(true);connection.setRequestProperty("Content-Type","application/x-www-form-urlencoded");try(java.io.OutputStream out=connection.getOutputStream()){out.write(body.getBytes(StandardCharsets.UTF_8));}}
            int status=connection.getResponseCode();if(status!=200)throw new java.io.IOException("HTTP "+status);
            try(java.io.InputStream in=connection.getInputStream()){
                java.io.ByteArrayOutputStream buffer=new java.io.ByteArrayOutputStream();byte[] bytes=new byte[8192];int count;while((count=in.read(bytes))!=-1)buffer.write(bytes,0,count);
                String value=buffer.toString("UTF-8");return "null".equals(value.trim())?new JSONObject():new JSONObject(value);
            }
        }finally{connection.disconnect();}
    }
    private String encode(String value)throws Exception{return URLEncoder.encode(value,"UTF-8");}
    private JSONObject read(String uid,String node,String token,String query)throws Exception{return request(DATABASE+"/users/"+uid+"/"+node+".json?auth="+encode(token)+query,null);}
    private void condition(SharedPreferences state,String key,boolean active,String title,String body,String route,SessionStore store,String generation)throws Exception{
        synchronized(store){
            if(!store.matches(generation))return;
            boolean seen=state.getBoolean(key,false);
            if(active&&!seen)show(context,title,body,route,key.hashCode());
            state.edit().putBoolean(key,active).commit();
        }
    }
    @NonNull @Override public Result doWork(){
        if(Build.VERSION.SDK_INT>=33&&context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return Result.success();
        SessionStore store=MainActivity.getSession(context);
        try {
            JSONObject session=store.get();if(session==null)return Result.success();
            String generation=session.getString("generation"),uid=session.getString("uid");
            JSONObject refreshed=request("https://securetoken.googleapis.com/v1/token?key="+API_KEY,"grant_type=refresh_token&refresh_token="+encode(session.getString("refreshToken")));
            if(!uid.equals(refreshed.getString("user_id")))return Result.failure();
            store.refresh(generation,refreshed.getString("refresh_token"));String token=refreshed.getString("id_token");
            JSONObject preferences=read(uid,"settings/preferences",token,"");
            if(!preferences.optBoolean("alertsEnabled",true))return Result.success();
            JSONObject devices=read(uid,"devices",token,""), telemetry=read(uid,"telemetry",token,"");
            SharedPreferences state=context.getSharedPreferences("alerts",Context.MODE_PRIVATE);
            String prefix=uid+":";long now=System.currentTimeMillis();
            Iterator<String> ids=devices.keys();
            while(ids.hasNext()) {
                String id=ids.next();JSONObject device=devices.getJSONObject(id),reading=telemetry.optJSONObject(id);
                long received=reading==null?0:reading.optLong("receivedAt",0);boolean fresh=AlertRules.fresh(received,now);
                // Never announce an unprovisioned device as disconnected.
                boolean disconnected=received>0&&!fresh;
                condition(state,prefix+"offline:"+id,disconnected,"Aire sin conexión",device.optString("name","Aire")+": no hay lecturas recientes.","control",store,generation);
                double watts=reading==null?0:reading.optDouble("powerW",0);
                condition(state,prefix+"power:"+id,fresh&&watts>preferences.optDouble("powerLimit",3000),"Potencia elevada",device.optString("name","Aire")+": "+Math.round(watts)+" W, sobre el límite configurado.","metricas",store,generation);
            }
            String month=Instant.ofEpochMilli(now).atZone(ZoneId.of("America/Managua")).toLocalDate().toString().substring(0,7);
            JSONObject daily=read(uid,"daily",token,"&orderBy="+encode("\"date\"")+"&startAt="+encode("\""+month+"-01\"")+"&endAt="+encode("\""+month+"-31\""));
            double energy=0;Iterator<String> rows=daily.keys();while(rows.hasNext())energy+=daily.getJSONObject(rows.next()).optDouble("energyKwh",0);
            double cost=energy*preferences.optDouble("rate",6.85);
            condition(state,prefix+"budget:"+month,cost>=preferences.optDouble("budget",1200),"Presupuesto alcanzado",String.format(Locale.US,"Consumo del mes: %.2f kWh. Costo estimado: C$ %.2f.",energy,cost),"metricas",store,generation);
            JSONObject schedules=read(uid,"schedules",token,"");long previous=state.getLong(prefix+"checked",now);Iterator<String> schedulesIds=schedules.keys();
            while(schedulesIds.hasNext()) {
                String id=schedulesIds.next();JSONObject schedule=schedules.getJSONObject(id);if(!schedule.optBoolean("enabled",false))continue;
                JSONArray days=schedule.optJSONArray("days");int mask=0;if(days!=null)for(int i=0;i<days.length();i++)mask|=1<<days.getInt(i);
                if(AlertRules.scheduleDue(schedule.getString("time"),mask,now,previous)){
                    synchronized(store){
                        long notified=state.getLong(prefix+"schedule:"+id,0);
                        if(store.matches(generation)&&now-notified>30*60*1000L){show(context,"Horario programado",schedule.optString("label","Horario")+" · "+schedule.getString("time")+". La ejecución depende de la ESP32; revisa el estado del aire.","ajustes",(prefix+"schedule:"+id).hashCode());state.edit().putLong(prefix+"schedule:"+id,now).commit();}
                    }
                }
            }
            synchronized(store){if(store.matches(generation))state.edit().putLong(prefix+"checked",now).commit();}
            return Result.success();
        }catch(Exception ignored){return Result.retry();}
    }
}
