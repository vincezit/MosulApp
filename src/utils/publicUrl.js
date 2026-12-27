/**
 * Resolves a path inside `public/` against Vite's configured `BASE_URL`.
 * Returns `/<path>` in local dev, Capacitor Android, and Node tests,
 * and `/<repo-name>/<path>` when built for a GitHub Pages project subpath.
 */
export function publicUrl(relPath) {
    const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
    const normalizedBase = base.endsWith('/') ? base : `${base}/`;
    const cleanRel = String(relPath || '').replace(/^\/+/, '');
    return `${normalizedBase}${cleanRel}`;
}

