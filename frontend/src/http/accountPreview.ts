export function accountPreview(signal: AbortSignal) {
    return fetch('https://api.innoprog.ru/platform/session/id/account-preview', {
        method: 'POST', credentials: 'include', cache: 'no-store', signal,
    });
}

// Only an explicit empty preview should interrupt automatic sign-in.
export async function hasNoIdSession() {
    try {
        return (await accountPreview(AbortSignal.timeout(2000))).status === 204;
    } catch {
        return false;
    }
}
