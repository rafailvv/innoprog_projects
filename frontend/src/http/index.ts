import axios from 'axios';

const api = axios.create({
    baseURL: '/api/lite',
    xsrfCookieName: 'csrftoken',
    xsrfHeaderName: 'X-CSRFToken',
    headers: { Accept: 'application/json' },
});

export const idStart = '/api/lite/auth/id/start';
export const signedOut = '/signed-out';

export const idFailed = location.pathname === '/login' && new URLSearchParams(location.search).get('id') === 'failed';

export function mediaPath(value?: string | null) {
    if (!value) return undefined;
    try {
        const url = new URL(value, location.origin);
        if (url.origin === location.origin && url.pathname.startsWith('/api/lite/media/')) {
            return url.pathname + url.search;
        }
    } catch {
        return undefined;
    }
}

export default api;
