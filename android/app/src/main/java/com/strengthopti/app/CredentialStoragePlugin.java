package com.strengthopti.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "CredentialStorage")
public class CredentialStoragePlugin extends Plugin {
    private static final String AUTH_TOKEN = "sb-uwfiyzkqoevhtrvmuxcf-auth-token";
    private static final String KEY_ALIAS = "strengthopti.credentials.v1";
    private static final String KEY_STORE = "AndroidKeyStore";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;

    private SharedPreferences preferences() {
        return getContext().getSharedPreferences("encrypted_credentials", Context.MODE_PRIVATE);
    }

    private String validatedKey(PluginCall call) {
        String key = call.getString("key");
        if ("hybrid_app_data_v4".equals(key) || AUTH_TOKEN.equals(key)
                || (AUTH_TOKEN + "-code-verifier").equals(key)
                || (AUTH_TOKEN + "-user").equals(key)) {
            return key;
        }
        throw new IllegalArgumentException("Invalid credential key");
    }

    private SecretKey encryptionKey(boolean create) throws Exception {
        KeyStore store = KeyStore.getInstance(KEY_STORE);
        store.load(null);
        SecretKey existing = (SecretKey) store.getKey(KEY_ALIAS, null);
        if (existing != null) {
            return existing;
        }
        if (!create || !preferences().getAll().isEmpty()) {
            throw new IllegalStateException("Missing credential key");
        }
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEY_STORE);
        generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build());
        return generator.generateKey();
    }

    @PluginMethod
    public synchronized void get(PluginCall call) {
        try {
            String key = validatedKey(call);
            String stored = preferences().getString(key, null);
            JSObject result = new JSObject();
            if (stored == null) {
                result.put("value", JSONObject.NULL);
            } else {
                ByteBuffer payload = ByteBuffer.wrap(Base64.decode(stored, Base64.NO_WRAP));
                byte[] iv = new byte[IV_BYTES];
                payload.get(iv);
                byte[] ciphertext = new byte[payload.remaining()];
                payload.get(ciphertext);
                Cipher cipher = Cipher.getInstance(TRANSFORMATION);
                cipher.init(Cipher.DECRYPT_MODE, encryptionKey(false), new GCMParameterSpec(TAG_BITS, iv));
                cipher.updateAAD(key.getBytes(StandardCharsets.UTF_8));
                result.put("value", new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8));
            }
            call.resolve(result);
        } catch (Exception failure) {
            call.reject("Credential read failed");
        }
    }

    @PluginMethod
    public synchronized void set(PluginCall call) {
        try {
            String key = validatedKey(call);
            String value = call.getString("value");
            if (value == null) {
                call.reject("Expected a string credential");
                return;
            }
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, encryptionKey(true));
            cipher.updateAAD(key.getBytes(StandardCharsets.UTF_8));
            byte[] iv = cipher.getIV();
            if (iv.length != IV_BYTES) {
                throw new IllegalStateException("Unexpected IV size");
            }
            byte[] ciphertext = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            byte[] payload = ByteBuffer.allocate(iv.length + ciphertext.length).put(iv).put(ciphertext).array();
            String encoded = Base64.encodeToString(payload, Base64.NO_WRAP);
            if (!preferences().edit().putString(key, encoded).commit()) {
                throw new IllegalStateException("Credential write failed");
            }
            call.resolve();
        } catch (Exception failure) {
            call.reject("Credential write failed");
        }
    }

    @PluginMethod
    public synchronized void remove(PluginCall call) {
        try {
            String key = validatedKey(call);
            if (!preferences().edit().remove(key).commit()) {
                throw new IllegalStateException("Credential removal failed");
            }
            call.resolve();
        } catch (Exception failure) {
            call.reject("Credential removal failed");
        }
    }
}
