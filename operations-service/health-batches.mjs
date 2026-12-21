import {createHash} from 'node:crypto';
import {HEALTH_BATCH_SIZE, healthBatchLayout} from '../src/operations-model.js';

const invalid = () => Object.assign(new Error('同步批次的顺序、记录或数量不符，请重新同步。'), {status:400});
const sections = [['violations','record_id'],['reviews','review_id']];

// Called under the site's row lock. Keep only permitted fields while waiting
// for the next request. A replay of an identical request has no side effects.
export function acceptHealthBatch(state, input, stamp, cleanSnapshot) {
  const {part, violationsCount, reviewsCount, snapshot} = input;
  if (![violationsCount, reviewsCount].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 1000) ||
      violationsCount + reviewsCount <= HEALTH_BATCH_SIZE || !Number.isSafeInteger(part) || part < 1 ||
      !snapshot || typeof snapshot !== 'object') throw invalid();
  const layout = healthBatchLayout(violationsCount, reviewsCount, part);
  const hashes = state.hashes || [];
  if (part > layout.parts || part > hashes.length + 1 ||
      (hashes.length && (violationsCount !== state.violationsCount || reviewsCount !== state.reviewsCount))) throw invalid();
  const digest = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
  const receipt = {received:part, saved:part === layout.parts};
  if (part <= hashes.length) {
    if (hashes[part - 1] !== digest) throw invalid();
    return {receipt};
  }
  if (part > 1 && Object.keys(snapshot).some(k => k !== 'violations' && k !== 'reviews')) throw invalid();
  for (const [type] of sections) {
    const section = snapshot[type];
    if (!section || (part > 1 && Object.keys(section).some(k => k !== 'records'))) throw invalid();
    const rows = section.records;
    const count = type === 'reviews' ? reviewsCount : violationsCount;
    if (!(part === 1 && !count && rows === null) &&
        (!Array.isArray(rows) || rows.length !== layout[type])) throw invalid();
    if (count && section.requestFailed === true) throw invalid();
  }

  const chunk = cleanSnapshot(input, stamp, {fragment:true});
  const combined = part === 1 ? chunk : state.pending;
  if (!combined) throw invalid();
  if (part === 1) {
    // The usual per-read projection cannot validate the denominator until
    // all negatives arrive. Retain only the candidate count and recheck it.
    const total = snapshot.reviews.review_count;
    if (Number.isSafeInteger(total) && total >= 0 && total <= 1000 && chunk.reviews.complete) {
      combined.reviews.review_count = total;
    }
  }
  for (const [type, id] of sections) {
    const rows = chunk[type].records;
    if ((rows?.length ?? 0) !== layout[type]) throw invalid();
    if (part > 1 && rows.length) combined[type].records.push(...rows);
    const all = combined[type].records;
    if (all && new Set(all.map(row => row[id].trim())).size !== all.length) throw invalid();
  }
  const next = {batchId:state.batchId, owner:state.owner, hashes:[...hashes,digest], violationsCount, reviewsCount};
  if(state.autoId)next.autoId=state.autoId;
  if(state.expiresAt)next.expiresAt=state.expiresAt;
  if (!receipt.saved) return {receipt, next:{...next, pending:combined}};
  return {receipt, next, completed:cleanSnapshot({snapshot:combined}, stamp)};
}
