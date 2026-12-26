import mongoose from 'mongoose';
import * as webpush from 'web-push';
import { PushSubscription } from '../models/PushSubscription.js';

let configured = false;
let activePublicKey = '';
let usingEphemeralKeys = false;

function ensureVapidConfigured() {
  if (configured) return activePublicKey;
  configured = true;

  const envPub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:admin@krikbuzz.live').trim();

  if (envPub && envPriv) {
    webpush.setVapidDetails(subject, envPub, envPriv);
    activePublicKey = envPub;
    usingEphemeralKeys = false;
  } else {
    const generated = webpush.generateVAPIDKeys();
    webpush.setVapidDetails(subject, generated.publicKey, generated.privateKey);
    activePublicKey = generated.publicKey;
    usingEphemeralKeys = true;
  }
  return activePublicKey;
}

export function getVapidPublicKeyInfo() {
  const publicKey = ensureVapidConfigured();
  return { publicKey, persistent: !usingEphemeralKeys };
}

export async function savePushSubscription({ subscription, matchId = 'demo', userAgent = '' }) {
  ensureVapidConfigured();
  const doc = await PushSubscription.findOneAndUpdate(
    { endpoint: subscription.endpoint },
    {
      $set: {
        endpoint: subscription.endpoint,
        keys: {
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
        },
        matchId,
        userAgent: String(userAgent || '').slice(0, 140),
      },
    },
    { upsert: true, new: true }
  ).lean();
  return doc;
}

export async function deletePushSubscription(endpoint) {
  await PushSubscription.deleteOne({ endpoint });
}

/**
 * Fires real server-pushed VAPID Web Push notifications on confirmed live wickets
 * (reaches subscribers even when the Krikbuzz tab is completely closed!).
 * Auto-prunes expired 404/410 endpoints cleanly.
 */
export async function sendWicketWebPush(matchId, ball) {
  if (mongoose.connection.readyState !== 1) return { sent: 0, failed: 0 };
  ensureVapidConfigured();

  const subs = await PushSubscription.find({ matchId }).limit(500).lean();
  if (subs.length === 0) return { sent: 0, failed: 0 };

  const payload = JSON.stringify({
    title: `WICKET! ${ball.dismissedBatter || ball.striker} OUT`,
    body: `${ball.overDisplay}: ${ball.bowler} strikes (${ball.wicketKind || 'out'}) · ${ball.battingTeam} ${ball.scoreSnapshot.runs}/${ball.scoreSnapshot.wickets}`,
    tag: `krikbuzz-wicket-${ball.seq}`,
    url: '/live',
    seq: ball.seq,
  });

  let sent = 0;
  let failed = 0;
  const expiredEndpoints = [];

  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          payload,
          { TTL: 120 }
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          expiredEndpoints.push(sub.endpoint);
        }
      }
    })
  );

  if (expiredEndpoints.length > 0) {
    await PushSubscription.deleteMany({ endpoint: { $in: expiredEndpoints } }).catch(() => {});
  }

  return { sent, failed };
}
