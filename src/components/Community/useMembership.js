import { useEffect, useState } from 'react';
import { requestMembership, setCommunityAccess } from '../../utils/supabase';

const checking = { status: 'checking' };

export function useMembership(enabled) {
    const [membership, setMembership] = useState(checking);
    const [revision, setRevision] = useState(0);

    useEffect(() => {
        if (!enabled) {
            setMembership(checking);
            setCommunityAccess(false);
            return;
        }
        let active = true;
        let busy = false;
        let controller;
        const refresh = async () => {
            if (busy || document.hidden) return;
            busy = true;
            controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 15000);
            const result = await requestMembership(controller.signal).catch(() => ({ status: 'unavailable' }));
            clearTimeout(timeout);
            if (active) {
                setCommunityAccess(result.status === 'approved');
                setMembership(result);
            }
            busy = false;
        };
        refresh();
        const timer = setInterval(refresh, 60000);
        window.addEventListener('focus', refresh);
        window.addEventListener('online', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            active = false;
            controller?.abort();
            clearInterval(timer);
            window.removeEventListener('focus', refresh);
            window.removeEventListener('online', refresh);
            document.removeEventListener('visibilitychange', refresh);
            setCommunityAccess(false);
        };
    }, [enabled, revision]);

    return [membership, () => {
        setMembership(checking);
        setRevision(n => n + 1);
    }];
}
