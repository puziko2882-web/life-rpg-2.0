/**
 * Immutable reward ledger primitives.
 * A ledger entry records the exact delta so a future undo can reverse only
 * that action instead of trying to infer a delta from a capped activity ring.
 */
export function createRewardEntry({ id, questId, date, sphere, xp, points, createdAt = new Date().toISOString() }) {
  if (!id || !questId || !date || !sphere) throw new TypeError('Missing reward ledger identity');
  const safeXp = Number(xp);
  const safePoints = Number(points);
  if (!Number.isFinite(safeXp) || !Number.isFinite(safePoints)) throw new TypeError('Reward values must be finite numbers');
  return {
    id,
    type: 'quest-completion',
    questId,
    date,
    sphere,
    xpDelta: safeXp,
    activityDelta: safePoints,
    createdAt,
    reversedAt: null
  };
}

export function reverseRewardEntry(entry, reversedAt = new Date().toISOString()) {
  if (!entry || entry.type !== 'quest-completion') throw new TypeError('Unsupported reward entry');
  if (entry.reversedAt) return entry;
  return { ...entry, reversedAt };
}

export function sumActiveRewards(entries = []) {
  return entries.filter(entry => !entry.reversedAt).reduce((total, entry) => ({
    xp: total.xp + Number(entry.xpDelta || 0),
    activity: total.activity + Number(entry.activityDelta || 0)
  }), { xp: 0, activity: 0 });
}
