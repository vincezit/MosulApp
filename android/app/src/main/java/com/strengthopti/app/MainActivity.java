package com.strengthopti.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.community.database.sqlite.CapacitorSQLitePlugin;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(CapacitorSQLitePlugin.class);
        registerPlugin(BackgroundTrackingPlugin.class);
        registerPlugin(CredentialStoragePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
