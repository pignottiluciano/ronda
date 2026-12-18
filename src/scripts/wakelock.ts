// Keeps the screen on while a turn runs. The browser drops the lock when the tab is hidden, so callers ask again on return.
let wakeLock: WakeLockSentinel | null = null;

const KEY = 'ronda.screen'; // 'off' when the person turned it off; on otherwise

export function screenKept(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setScreenKept(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Blocked storage: it just won't persist.
  }
  if (!on) releaseScreen();
}

export async function holdScreen() {
  if (!screenKept() || (wakeLock && !wakeLock.released)) return;
  try {
    wakeLock = (await navigator.wakeLock?.request('screen')) ?? null;
  } catch {
    wakeLock = null; // unsupported or refused: the clock still works, the screen may dim
  }
}

export function releaseScreen() {
  wakeLock?.release().catch(() => {});
  wakeLock = null;
}
