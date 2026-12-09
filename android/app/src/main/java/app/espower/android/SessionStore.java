package app.espower.android;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONObject;
import java.security.KeyStore;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

final class SessionStore {
    private static final String ALIAS="espower_session";
    private final SharedPreferences prefs;
    SessionStore(Context context) { prefs=context.getSharedPreferences("session",Context.MODE_PRIVATE); }
    private SecretKey key() throws Exception {
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(!ks.containsAlias(ALIAS)) {
            KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());generator.generateKey();
        }
        return (SecretKey)ks.getKey(ALIAS,null);
    }
    synchronized JSONObject get() throws Exception {
        String data=prefs.getString("cipher",null);if(data==null)return null;
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(prefs.getString("iv",""),Base64.NO_WRAP)));
        return new JSONObject(new String(cipher.doFinal(Base64.decode(data,Base64.NO_WRAP)),java.nio.charset.StandardCharsets.UTF_8));
    }
    synchronized void set(String uid,String token) throws Exception {
        JSONObject previous=get();String generation=previous!=null&&uid.equals(previous.optString("uid"))?previous.getString("generation"):UUID.randomUUID().toString();
        write(new JSONObject().put("uid",uid).put("refreshToken",token).put("generation",generation));
    }
    private void write(JSONObject data) throws Exception {
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key());
        prefs.edit().putString("iv",Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)).putString("cipher",Base64.encodeToString(cipher.doFinal(data.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8)),Base64.NO_WRAP)).commit();
    }
    synchronized boolean matches(String generation) throws Exception {JSONObject data=get();return data!=null&&generation.equals(data.optString("generation"));}
    synchronized void refresh(String generation,String token) throws Exception {JSONObject data=get();if(data!=null&&generation.equals(data.optString("generation"))){data.put("refreshToken",token);write(data);}}
    synchronized void clear(){prefs.edit().clear().commit();}
}
