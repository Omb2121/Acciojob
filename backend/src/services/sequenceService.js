import { Counter } from '../models/Counter.js';
import { Ball } from '../models/Ball.js';

const GLOBAL_SEQ_ID = 'global_ball_seq';

/**
 * Ensures the persistent MongoDB Counter is at least as high as the maximum
 * `seq` currently stored in the `balls` collection.
 * Guarantees the sequence number never resets after restarts or crashes.
 */
export async function syncGlobalSequence() {
  const maxBall = await Ball.findOne({}, { seq: 1 }).sort({ seq: -1 }).lean();
  const floor = maxBall?.seq || 0;

  const counter = await Counter.findOneAndUpdate(
    { _id: GLOBAL_SEQ_ID },
    { $max: { value: floor } },
    { new: true, upsert: true }
  ).lean();

  return counter?.value ?? floor;
}

/**
 * Atomically allocates and persists the next globally increasing integer sequence number.
 */
export async function nextGlobalSeq() {
  const updated = await Counter.findOneAndUpdate(
    { _id: GLOBAL_SEQ_ID },
    { $inc: { value: 1 } },
    { new: true, upsert: true }
  ).lean();

  return updated.value;
}

export async function getCurrentGlobalSeq() {
  const counter = await Counter.findById(GLOBAL_SEQ_ID).lean();
  return counter?.value ?? 0;
}
