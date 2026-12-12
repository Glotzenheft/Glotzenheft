export const MOBILE_TAB_KEY = 'glotzenheft.mobileTab';
export const SEARCH_HISTORY_PREFIX = 'glotzenheft.search.history.v1.';

// Keep device preferences and account-specific local histories across sign-ins.
export function clearAccountData(): void {
    for (const key of Object.keys(localStorage)) {
        if (key !== MOBILE_TAB_KEY && !key.startsWith(SEARCH_HISTORY_PREFIX)) {
            localStorage.removeItem(key);
        }
    }
}
