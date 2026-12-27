// Telemetry & Event Logger for StrengthOptiApp Workout Engine
// Tracks 1eRM calculations, fatigue application, reactive recalculations,
// user input auto-regulation, and learnable constant updates in real-time.

class EngineTelemetry {
    constructor() {
        this.listeners = new Set();
        this.events = [];
        this.isRecording = false;
        this.startTime = null;
        this.sessionId = null;
        this.lastSignatures = new Map();
    }

    startRecording(sessionId) {
        this.isRecording = true;
        this.startTime = Date.now();
        this.sessionId = sessionId || Date.now();
        this.lastSignatures.clear();
        this.log('WORKOUT_START', {
            sessionId: this.sessionId,
            timestamp: this.startTime,
            startTimeStr: new Date(this.startTime).toLocaleTimeString()
        }, `Workout recording initiated (Session ID: ${this.sessionId})`);
    }

    stopRecording() {
        const durationMs = this.startTime ? Date.now() - this.startTime : 0;
        this.isRecording = false;
        this.log('WORKOUT_END', {
            sessionId: this.sessionId,
            durationMs,
            durationFormatted: this.formatDuration(durationMs)
        }, `Workout recording completed. Duration: ${this.formatDuration(durationMs)}`);
    }

    formatDuration(ms) {
        const totalSecs = Math.floor(ms / 1000);
        const mins = Math.floor(totalSecs / 60);
        const secs = totalSecs % 60;
        return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }

    log(type, data, message) {
        // Smart deduplication to prevent React render-loop spam
        const dedupeKey = `${type}_${data?.lift || ''}_${data?.constant || ''}_${data?.setIndex || ''}`;
        const currentSignature = JSON.stringify({
            target1RM: data?.target1RM,
            suggestedLoad: data?.suggestedLoad,
            reps: data?.reps,
            rpe: data?.rpe,
            weight: data?.weight,
            k: data?.k,
            constant: data?.constant,
            sensitivity: data?.sensitivity,
            implied1eRM: data?.implied1eRM ? Math.round(data.implied1eRM * 10) / 10 : undefined,
            discount: data?.discount ? Math.round(data.discount * 100) : undefined
        });

        if (this.lastSignatures.get(dedupeKey) === currentSignature &&
            type !== 'WORKOUT_START' && type !== 'WORKOUT_END' && type !== 'COMMIT') {
            return;
        }
        this.lastSignatures.set(dedupeKey, currentSignature);

        const event = {
            id: `evt_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
            timestamp: Date.now(),
            timeOffsetMs: this.startTime ? Date.now() - this.startTime : 0,
            type, // 'WORKOUT_START' | '1ERM' | 'FATIGUE' | 'WEIGHT_REC' | 'USER_INPUT' | 'RECALC' | 'LEARNED_CONSTANTS' | 'COMMIT' | 'WORKOUT_END'
            data,
            message
        };

        this.events.push(event);
        if (this.events.length > 2500) {
            this.events.shift();
        }

        // Color-coded console logging for developer tools & debugging
        const colorMap = {
            WORKOUT_START: 'color: #3b82f6; font-weight: bold; background: #1e3a8a33; padding: 2px 6px; border-radius: 4px;',
            '1ERM': 'color: #a855f7; font-weight: bold;',
            FATIGUE: 'color: #f59e0b; font-weight: bold;',
            WEIGHT_REC: 'color: #06b6d4; font-weight: bold;',
            USER_INPUT: 'color: #ec4899; font-weight: bold;',
            RECALC: 'color: #10b981; font-weight: bold;',
            LEARNED_CONSTANTS: 'color: #eab308; font-weight: bold; background: #713f1233; padding: 2px 6px; border-radius: 4px;',
            COMMIT: 'color: #22c55e; font-weight: bold;',
            WORKOUT_END: 'color: #3b82f6; font-weight: bold; background: #1e3a8a33; padding: 2px 6px; border-radius: 4px;'
        };

        const style = colorMap[type] || 'color: #94a3b8; font-weight: bold;';
        console.log(`%c[ENGINE-${type}] ${message}`, style, data);

        this.listeners.forEach(cb => {
            try {
                cb(event, this.events);
            } catch (err) {
                console.error("Telemetry listener error:", err);
            }
        });
    }

    subscribe(cb) {
        this.listeners.add(cb);
        return () => this.listeners.delete(cb);
    }

    getEvents() {
        return [...this.events];
    }

    clear() {
        this.events = [];
        this.listeners.forEach(cb => cb(null, this.events));
    }
}

export const engineTelemetry = new EngineTelemetry();
