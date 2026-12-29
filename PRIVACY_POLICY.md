# Privacy Policy & Health Disclaimer for Mosul

**Last Updated:** December 29, 2026

Mosul ("we", "our", or "the App") is an independent, free, and open-source fitness optimization application. We are deeply committed to protecting your privacy and ensuring you have complete transparency and control over your personal training data.

---

## 1. Core Privacy Philosophy: Local-First

Unlike conventional fitness apps that collect your workout data on remote corporate servers for advertising or monetization, **Mosul is built on a Local-First architecture**.

* **Your workout logs, exercise notes, set-by-set reps, weight, and RPE are stored directly on your personal device** in SQLite on Android or IndexedDB in a web browser. Android uses the system Keystore to protect account credentials and session tokens. The training database relies on device protections. Web credentials use browser storage.
* We do **not** sell, rent, monetize, or share your personal data with data brokers or advertising networks.
* The App is **100% free of charge**, contains no advertisements, and contains no commercial tracking SDKs.

---

## 2. Information We Process

### A. Local training data
Mosul also keeps a rolling recovery copy of up to 200 recent log entries and selected settings in local storage when space permits. Clearing app or site data can erase both copies. Export a separate backup to protect against device loss. The app stores the following information on your device. You can include it in a backup or copy selected details using AI Coach.
* Detailed workout history (exercises performed, sets, reps, weight, RPE, rest intervals, and personal notes).
* Target weights, fatigue indicators, and local recovery state.
* Local training program schedules and preferences.

### B. Data Synced to the Cloud (Only If Community / Social is Enabled)
Community is optional. Requesting access creates a Supabase account and a minimal profile. The organizer reviews your public ID, request time and membership status. To help them recognize you, send them your public ID privately. The app checks your status while open. You can withdraw and request account deletion in Settings at any stage.

After approval, Mosul syncs your display name, game statistics, rankings, friend requests and shared avatar information. Rejection or suspension blocks further community access. Previously stored data remains until removed. Existing accounts keep their records while awaiting review.

* Members can see your public ID, level, scores and ranking. Your name is shown to friends and people you send a friend request to.
* Accepted friends can also see your avatar, physique, training statistics, lift estimates and relative strength. Combining lift and strength data can reveal approximate bodyweight.
* Enabling gym visibility makes your name searchable by members. Your gym name and identifier are shown to visible members of the same gym. A removal may remain pending until the server confirms the change.
* Approved members can see your published routes, efforts and exercise submissions, including associated public IDs. Others can save copies. Previously public contributions may already have been copied. Route trimming reduces location exposure, but the remaining path and any name or city you enter can still reveal places you visit.

### C. Device Permissions Used
* **Location (GPS):** When using the Run Tracker or searching for nearby gym facilities, the App requests device location permissions via `@capacitor/geolocation`.
  * **Run Tracking:** GPS coordinates are processed live on device to compute elapsed distance, elevation gain, and pace. Your original track stays on the device unless you export it. When you choose to publish a route, the app removes 200–400 m around each endpoint before upload. If the route cannot be trimmed safely, publication stops.
  * **Gym Search:** Coarsened coordinates (~100m precision) are used in a transient radius query to find nearby fitness facilities.
* **Screen Keep-Awake:** Used during active workouts and runs to prevent screen sleep while tracking.

---

## 3. Third-Party Services

Network services receive your IP address when your device contacts them. These services support the following features.

1. **Supabase (Backend Infrastructure):**
   * *Purpose:* Hosts user community profiles, leaderboards, raid boss state, and optional user-published Community Routes (with start/end privacy zones trimmed).
   * *Security:* Database Row-Level Security (RLS) restricts access; data is transmitted over TLS.
2. **OpenStreetMap, Overpass API & Esri ArcGIS Online:**
   * *Purpose:* Provides map tiles (`server.arcgisonline.com` / OpenStreetMap) and searches for nearby fitness centers and gyms.
   * *Data Shared:* Transient geographical tile requests and coarsened radius queries.
3. **Open-Meteo Elevation API:**
   * Online elevation is off by default. You can enable it for one activity independently of community sharing. If local terrain is unavailable, the app sends sampled coordinates rounded to three decimal places, excluding samples within 400 m of either endpoint. Otherwise it uses local terrain or recorded altitude.
4. **GitHub Raw (Public Domain Exercise Catalog):**
   * *Purpose:* On-demand download of public exercise instructional metadata (when Exercise Database Consent is enabled).
5. **YouTube Privacy-Enhanced Mode (youtube-nocookie.com):**
   * *Purpose:* Embedded video player for exercise form demonstrations. Loading videos may be subject to Google/YouTube's privacy practices.

The app and walkthrough serve their fonts locally.

---

## 4. User Rights & Data Deletion ("Right to be Forgotten")

* **Export JSON** saves a readable file with your private training history and settings. Recovery keys and session tokens are excluded. Protect older full backups like passwords because they may contain an account recovery secret.
* **Encrypted Account Transfer** includes your recovery credentials when available. Keep the passphrase separate. Restoring replaces local history and settings. An ordinary or legacy JSON restore keeps your current account. An encrypted transfer replaces the account keys and turns off community sharing until you opt in again.
* **AI Coach** prepares text locally. Age, sex and bodyweight are off by default. Review the preview before copying to your clipboard. If you paste it into a chatbot, its provider receives the pasted information.
* **Opting out** stops new community sync and requests deletion of your cloud account. Local training history stays on the device. Previously contributed exercise data may remain without your account identifier.
* **Delete Account & Wipe All Data** also erases this device’s training database after the cloud step succeeds. If the app cannot confirm cloud deletion, it keeps your local data and recovery information. Keep the app installed, reconnect and retry in Settings. Retrying account deletion alone leaves your training data in place.
* **Copies and backups** you exported or shared are outside the app’s control. Removal from active cloud records does not establish when infrastructure backups expire.

---

## 5. Medical & Health Disclaimer

> [!IMPORTANT]
> **PLEASE READ CAREFULLY BEFORE USING THIS APPLICATION:**
> 
> * **Not Medical Advice:** Mosul is an algorithmic training optimization and workout tracking tool. The suggestions, fatigue models, weight recommendations, and estimated 1-Rep Max calculations provided by the App do **not** constitute medical advice, physical therapy, diagnosis, or treatment.
> * **Consult a Physician:** Always consult with a qualified healthcare professional or physician before starting any new exercise, resistance training, running, or high-intensity athletic program.
> * **Assumption of Risk:** Heavy resistance training and intense physical exercise carry inherent risks of injury. You acknowledge and agree that your participation in any physical activity guided or tracked by the App is entirely voluntary, and you assume all risks of injury, illness, or damage.

---

## 6. Children's Privacy
The App is not directed toward children under 16 years of age (or the applicable age of digital consent in your jurisdiction). We do not knowingly collect personal information from children.

---

## 7. Open Source & License
Mosul is distributed under the open-source **MIT License**. The application is provided "as is", without warranty of any kind.

---

## 8. Contact
For questions, privacy inquiries, or data requests regarding Mosul, please open an issue or discussion on the official project repository or contact the project maintainer.
