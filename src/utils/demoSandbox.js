/**
 * Hermetic in-memory storage sandbox for `?demo=1` (walkthrough iframe).
 * Imported as the very first module in `src/main.jsx` so that NO component
 * or utility (localStorage, sessionStorage, Preferences) ever reads from or
 * writes to the visitor's real browser storage on the same origin.
 */
function createMemoryStorage() {
    const map = new Map();
    return {
        get length() { return map.size; },
        clear() { map.clear(); },
        getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
        key(i) { return Array.from(map.keys())[i] ?? null; },
        removeItem(k) { map.delete(String(k)); },
        setItem(k, v) { map.set(String(k), String(v)); }
    };
}

export const IS_DEMO_MODE = typeof window !== 'undefined' &&
    new URLSearchParams(window.location?.search).get('demo') === '1';

if (IS_DEMO_MODE) {
    // Fail closed if a browser cannot isolate storage. Never fall back to the real profile.
    Object.defineProperties(window, {
        localStorage: { value: createMemoryStorage() },
        sessionStorage: { value: createMemoryStorage() },
        indexedDB: { value: undefined }
    });
    if (window.top === window) window.location.replace('./walkthrough.html');
}
