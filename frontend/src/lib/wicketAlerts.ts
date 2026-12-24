import type { BallRecord } from '../types';

const PREF_KEY = 'krikbuzz_wicket_alerts_enabled';

export function isNotificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getWicketAlertsPref(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) === 'true' && isNotificationsSupported() && Notification.permission === 'granted';
  } catch {
    return false;
  }
}

export function setWicketAlertsPref(enabled: boolean): void {
  try {
    localStorage.setItem(PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage limits
  }
}

export async function requestWicketAlertPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (!isNotificationsSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const result = await Notification.requestPermission();
    return result === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/**
 * Fires a real browser/PWA push notification strictly for a confirmed NEW live wicket.
 * Never fires on historical replay or initial load.
 */
export async function showWicketNotification(ball: BallRecord): Promise<boolean> {
  if (!isNotificationsSupported() || Notification.permission !== 'granted') return false;

  const title = `WICKET! ${ball.dismissedBatter || ball.striker} OUT`;
  const body = `${ball.overDisplay}: ${ball.bowler} strikes (${ball.wicketKind || 'out'}) · ${ball.battingTeam} ${ball.scoreSnapshot.runs}/${ball.scoreSnapshot.wickets}`;
  const options: NotificationOptions = {
    body,
    icon: '/icon.svg',
    badge: '/icon.svg',
    tag: `krikbuzz-wicket-${ball.seq}`,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(title, options);
      return true;
    }
    const n = new Notification(title, options);
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
