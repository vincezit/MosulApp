/**
 * PWA Background Runner
 * 
 * Provides background persistence for workout/endurance tracking:
 * 1. Screen WakeLock API: Prevents screen timeout during active workouts.
 * 2. Visibility change handling: Re-acquires WakeLock on app return and triggers
 *    wall-clock reconciliation callbacks.
 * 
 * Note: Audio looping and MediaSession hijacking have been completely removed
 * to prevent interrupting or conflicting with background music players (e.g. Spotify).
 */

import { registerPlugin } from '@capacitor/core';

let BackgroundTracking = null;
try {
  BackgroundTracking = registerPlugin('BackgroundTracking');
} catch (e) {
  // Graceful fallback on non-native environments
}

class BackgroundRunner {
  constructor() {
    this.wakeLock = null;
    this.isActive = false;
    this.visibilityListener = null;
    this.onVisibilityRestoredCallbacks = new Set();
  }

  /**
   * Start background persistence mechanisms (WakeLock + Visibility Listener + Native Foreground Service).
   * Best called within a user gesture (e.g., when the user taps 'Start Run' or logs a set).
   */
  async start() {
    if (this.isActive) return;
    this.isActive = true;

    // 1. Request Screen WakeLock
    await this.requestWakeLock();

    // 2. Start Native Android Foreground Service (keeps CPU & GPS alive in pocket)
    if (BackgroundTracking) {
      BackgroundTracking.start({
        title: 'StrengthOpti Tracking Active',
        text: 'Recording route and pace in background...'
      }).catch((err) => {
        console.debug('[BackgroundRunner] Native tracking service unavailable:', err?.message || err);
      });
    }

    // 3. Listen for visibility changes to re-acquire WakeLock and notify subscribers
    this.visibilityListener = () => {
      if (document.visibilityState === 'visible') {
        if (this.isActive) {
          this.requestWakeLock();
          // Notify any subscribers (e.g., timer reconciliation)
          this.onVisibilityRestoredCallbacks.forEach((cb) => {
            try {
              cb();
            } catch (err) {
              console.warn('[BackgroundRunner] Callback error:', err);
            }
          });
        }
      }
    };
    document.addEventListener('visibilitychange', this.visibilityListener);

    console.log('[BackgroundRunner] 🏃 Workout screen WakeLock and background persistence activated.');
  }

  /**
   * Stop all background persistence mechanisms.
   */
  async stop() {
    this.isActive = false;

    // Stop Native Android Foreground Service
    if (BackgroundTracking) {
      BackgroundTracking.stop().catch(() => {});
    }

    // Release WakeLock
    if (this.wakeLock) {
      try {
        await this.wakeLock.release();
      } catch {
        // Ignored
      }
      this.wakeLock = null;
    }

    // Remove listener
    if (this.visibilityListener && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      this.visibilityListener = null;
    }

    this.onVisibilityRestoredCallbacks.clear();
    console.log('[BackgroundRunner] ⏹️ WakeLock deactivated.');
  }

  /**
   * Request or re-acquire Screen WakeLock
   */
  async requestWakeLock() {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    try {
      this.wakeLock = await navigator.wakeLock.request('screen');
      this.wakeLock.addEventListener('release', () => {
        this.wakeLock = null;
      });
    } catch (err) {
      console.warn('[BackgroundRunner] WakeLock request error:', err.message);
    }
  }

  /**
   * Register a callback to execute when screen turns back on / becomes visible
   */
  onVisibilityRestored(callback) {
    this.onVisibilityRestoredCallbacks.add(callback);
    return () => this.onVisibilityRestoredCallbacks.delete(callback);
  }
}

export const backgroundRunner = new BackgroundRunner();
export default backgroundRunner;

