/** Demo mode lasts for the browser session and uses its own database. */
export const DEMO_FLAG = 'gb-demo';

export function isDemoMode(): boolean {
  try {
    return sessionStorage.getItem(DEMO_FLAG) === '1';
  } catch {
    return false;
  }
}

/** The database is chosen at startup, so switching modes reloads the page. */
export function enterDemo(): void {
  sessionStorage.setItem(DEMO_FLAG, '1');
  window.location.assign('/');
}

export function exitDemo(): void {
  sessionStorage.removeItem(DEMO_FLAG);
  window.location.assign('/');
}
