/**
 * Exercise Service
 * Handles on-demand fetching and caching of exercise instructions.
 * Source: wrkout/exercises.json (Public Domain / Unlicense)
 */

let cachedExercises = null;
let fetchPromise = null;

import { LOCAL_EXERCISES } from './localExercises.js';

const DATABASE_URL = "https://raw.githubusercontent.com/exercemus/exercises/master/exercises.json";

export const exerciseService = {
    /**
     * Fetches the exercise database if not already cached.
     */
    async ensureLoaded() {
        if (cachedExercises) return cachedExercises;
        if (fetchPromise) return fetchPromise;

        fetchPromise = (async () => {
            try {
                // 5s timeout for fetching the large JSON
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 5000);

                const response = await fetch(DATABASE_URL, { signal: controller.signal });
                clearTimeout(timeoutId);

                if (!response.ok) throw new Error("Failed to fetch exercise database");
                const data = await response.json();

                // Exercemus format is { categories: [], equipment: [], exercises: [] }
                const rawExercises = Array.isArray(data?.exercises) ? data.exercises : [];
                cachedExercises = rawExercises.filter(ex => ex && typeof ex === 'object' && typeof ex.name === 'string' && ex.name.trim().length > 0);
                return cachedExercises;
            } catch (err) {
                console.warn("ExerciseService: Fetch Error or Timeout", err); // Changed to warn
                fetchPromise = null;
                // Don't throw, just return empty array so app continues working
                return [];
            }
        })();

        return fetchPromise;
    },

    /**
     * Extracts YouTube ID from any YouTube URL (watch, shorts, embed, youtu.be, or raw 11-char ID).
     */
    getYoutubeId(url) {
        if (!url || typeof url !== 'string') return null;
        const clean = url.trim();
        // Raw 11-character video ID
        if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return clean;
        // Standard YouTube URL formats (watch?v=, embed/, youtu.be/, shorts/)
        const match = clean.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([a-zA-Z0-9_-]{11})/);
        if (match && match[1]) return match[1];
        // Broad regex fallback
        const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
        const broad = clean.match(regExp);
        return (broad && /^[a-zA-Z0-9_-]{11}$/.test(broad[2])) ? broad[2] : null;
    },

    /**
     * Synchronously searches only the local database.
     */
    findLocal(name) {
        return this.searchInArray(LOCAL_EXERCISES, name);
    },

    /**
     * Synchronously searches local database AND external cache if available.
     */
    findInCache(name) {
        // 1. Check Local (Fastest)
        const local = this.findLocal(name);
        if (local) return local;

        // 2. Check External Cache (if loaded)
        if (cachedExercises) {
            return this.searchInArray(cachedExercises, name, true);
        }

        return null;
    },

    /**
     * Internal helper to search a specific array for an exercise name.
     */
    searchInArray(arr, name, useMappings = false) {
        if (!name || !arr || !Array.isArray(arr)) return null;

        const cleanName = name.toLowerCase();

        // Exact
        let match = arr.find(ex => ex.name.toLowerCase() === cleanName);
        if (match) return match;

        // Start with
        match = arr.find(ex => ex.name.toLowerCase().startsWith(cleanName));
        if (match) return match;

        // Includes
        match = arr.find(ex => ex.name.toLowerCase().includes(cleanName));
        if (match) return match;

        if (useMappings) {
            const NAME_MAPPINGS = {
                "Squat": "Barbell Squat",
                "Squat (High Bar)": "Barbell Squat",
                "Squat (Low Bar)": "Barbell Squat",
                "Front Squat": "Front Barbell Squat",
                "Deadlift": "Barbell Deadlift",
                "Deadlift (Sumo)": "Sumo Deadlift",
                "RDL": "Romanian Deadlift",
                "Bulgarian Split Squat": "Split Squats",
                "Lunge": "Barbell Lunge",
                "Bench Press": "Barbell Bench Press",
                "Incline Bench": "Barbell Incline Bench Press",
                "Overhead Press": "Standing Military Press",
                "Dumbbell Press": "Arnold Dumbbell Press",
                "Dip": "Dips",
                "Pull Up": "Pullups",
                "Chin Up": "Chin-Up",
                "Lat Pulldown": "Wide-Grip Lat Pulldown",
                "Row": "Bent Over Barbell Row",
                "Calf Raise": "Standing Barbell Calf Raise",
                "Leg Press": "Leg Press",
                "Leg Curl": "Seated Leg Curl",
                "Leg Extension": "Leg Extensions",
                "Face Pull": "Face Pull",
                "Lateral Raise": "Side Lateral Raise",
                "Safety Bar Squat": "Barbell Squat",
                "Tricep Pushdown": "Triceps Pushdown",
                "Triceps Pushdown": "Triceps Pushdown",
                "Pullup": "Pullups"
            };

            const targetName = NAME_MAPPINGS[name] || name;
            const lowerTarget = targetName.toLowerCase();

            // 1. Exact Match (External)
            match = arr.find(ex => ex.name.toLowerCase() === lowerTarget);
            if (match) return match;

            // 2. Fuzzy Match (Start with)
            match = arr.find(ex => ex.name.toLowerCase().startsWith(lowerTarget));
            if (match) return match;

            // 3. Try variations
            const variations = [
                `barbell ${lowerTarget}`,
                `dumbbell ${lowerTarget}`,
                `cable ${lowerTarget}`,
                lowerTarget.replace('tricep', 'triceps')
            ];

            for (const v of variations) {
                match = arr.find(ex => ex.name.toLowerCase() === v);
                if (match) return match;
            }

            // 4. Broad Fuzzy Match (Inclusion)
            match = arr.find(ex => ex.name.toLowerCase().includes(lowerTarget));
        }

        return match || null;
    },

    async getExerciseInfo(name) {
        if (!name) return null;

        // 1. Try checking cache first (includes local)
        const cached = this.findInCache(name);
        if (cached) return cached;

        // 2. If not found and not cached, ensure loaded and try again
        const exercises = await this.ensureLoaded();
        if (!exercises || !Array.isArray(exercises)) return null;

        return this.searchInArray(exercises, name, true);
    }
};
