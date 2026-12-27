---
description: how to run the application in an Android Studio emulator
---

Follow these steps to build the app and run it on an emulated Android device.

### 1. Build and Sync
First, ensure the web assets are compiled and transferred to the Android project.

```bash
# Build the React web application
npm run build

# Sync the build with the Android project
npx cap sync
```

### 2. Open Android Studio
You can open the project directly from the command line:

```bash
npx cap open android
```

Alternatively, open **Android Studio** manually and select the `android/` folder inside the project directory.

### 3. Launch Emulator
1. Wait for Android Studio to finish indexing and Gradle sync (watch the progress bar at the bottom).
2. Look at the top toolbar for the **Device Manager** icon (or go to `Tools -> Device Manager`).
3. Select an existing emulator and click the **Run** (Play) button. If you don't have one, click `Create Device`.

### 4. Run the App
Once the emulator is booted:
1. Click the green **Run 'app'** button (Play icon) in the top toolbar of Android Studio.
2. Select your running emulator from the list.
3. Wait for the build to finish. The app will launch automatically on the emulator.

> [!TIP]
> If you make changes to the code, you only need to run `npm run build && npx cap sync` again, and then press the **Rerun** button in Android Studio.
