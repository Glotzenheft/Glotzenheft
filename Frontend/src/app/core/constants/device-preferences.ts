export const MOBILE_TAB_KEY = 'glotzenheft.mobileTab';

// Login and logout clear account data. The tab choice belongs to the device.
export function clearAccountData(): void {
    const mobileTab = localStorage.getItem(MOBILE_TAB_KEY);
    localStorage.clear();
    if (mobileTab !== null) localStorage.setItem(MOBILE_TAB_KEY, mobileTab);
}
