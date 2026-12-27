import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

const KEY = 'hybrid_app_data_v4';
const android = Capacitor.getPlatform() === 'android';
const credentials = android ? registerPlugin('CredentialStorage') : null;

// Serialize migration with token refresh and sign-out. Read errors must not be
// interpreted as a missing credential or trigger a fallback to plaintext.
export function createProtectedStore(native, legacy) {
    let queue = Promise.resolve();
    function serialize(operation) {
        const job = queue.then(operation);
        queue = job.catch(() => {});
        return job;
    }
    return {
        getItem: key => serialize(async () => {
            const { value } = await native.get({ key });
            const old = await legacy.getItem(key);
            if (old == null) return value;
            if (value == null) {
                await native.set({ key, value: old });
                const saved = await native.get({ key });
                if (saved.value !== old) throw new Error('Credential migration failed.');
            }
            await legacy.removeItem(key);
            return value ?? old;
        }),
        setItem: (key, value) => serialize(async () => {
            await native.set({ key, value });
            await legacy.removeItem(key);
        }),
        removeItem: key => serialize(async () => {
            await legacy.removeItem(key);
            await native.remove({ key });
        })
    };
}

const preferences = {
    getItem: async key => (await Preferences.get({ key })).value,
    setItem: (key, value) => Preferences.set({ key, value }),
    removeItem: key => Preferences.remove({ key })
};
const store = android ? createProtectedStore(credentials, preferences) : preferences;
export const authStorage = android ? createProtectedStore(credentials, window.localStorage) : undefined;

export const storage = {
    async get() {
        const value = await store.getItem(KEY);
        if (value == null) return null;
        const data = JSON.parse(value, (k, v) =>
            ['__proto__', 'constructor', 'prototype'].includes(k) ? undefined : v);
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
            throw new Error('Invalid stored credentials.');
        }
        return data;
    },
    set: data => store.setItem(KEY, JSON.stringify(data)),
    remove: () => store.removeItem(KEY)
};
