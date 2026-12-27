package com.strengthopti.app;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "BackgroundTracking")
public class BackgroundTrackingPlugin extends Plugin {

    private static String clampText(String raw, String fallback, int maxLen) {
        if (raw == null) return fallback;
        String cleaned = raw.replaceAll("[\\r\\n\\t]", " ").trim();
        if (cleaned.isEmpty()) return fallback;
        return cleaned.length() > maxLen ? cleaned.substring(0, maxLen) : cleaned;
    }

    @PluginMethod
    public void start(PluginCall call) {
        try {
            boolean hasFine = ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED;
            boolean hasCoarse = ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_COARSE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED;
            if (!hasFine && !hasCoarse) {
                call.reject("Location permission must be granted before starting background tracking.");
                return;
            }

            Intent serviceIntent = new Intent(getContext(), TrackingForegroundService.class);
            serviceIntent.setAction(TrackingForegroundService.ACTION_START);
            String title = clampText(call.getString("title"), "StrengthOpti Workout Active", 80);
            String text = clampText(call.getString("text"), "Recording GPS route and pace in background...", 160);
            serviceIntent.putExtra("title", title);
            serviceIntent.putExtra("text", text);
            ContextCompat.startForegroundService(getContext(), serviceIntent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to start foreground tracking service: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        try {
            Intent serviceIntent = new Intent(getContext(), TrackingForegroundService.class);
            serviceIntent.setAction(TrackingForegroundService.ACTION_STOP);
            getContext().stopService(serviceIntent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to stop foreground tracking service: " + e.getMessage());
        }
    }
}
