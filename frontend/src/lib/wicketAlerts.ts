import { apiRequest } from './api';
import type { BallRecord } from '../types';

const PREF_KEY = 'krikbuzz_wicket_alerts_enabled';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buf = new ArrayBuffer(rawData.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < rawData.length; i += 1) {
    out[i] = rawData.charCodeAt(i);
  }
  return out;
}

/**
 * Registers a real closed-tab VAPID PushSubscription with the backend when supported.
 * Gracefully falls back to open-tab ServiceWorker.showNotification() if unsupported.
 */
export async function syncWicketPushSubscription(enabled: boolean, matchId = 'demo'): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return false;
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    if (!enabled) {
      if (existing) {
        const endpoint = existing.endpoint;
        await existing.unsubscribe().catch(() => {});
        await apiRequest('/api/notifications/unsubscribe', {
          method: 'DELETE',
          body: JSON.stringify({ endpoint }),
        }).catch(() => {});
      }
      return true;
    }

    const { publicKey } = await apiRequest<{ publicKey: string }>('/api/notifications/vapid-public-key');
    if (!publicKey) return false;

    const sub =
      existing ||
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      }));

    await apiRequest('/api/notifications/subscribe', {
      method: 'POST',
      body: JSON.stringify({ matchId, subscription: sub.toJSON() }),
    });
    return true;
  } catch {
    return false;
  }
}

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
