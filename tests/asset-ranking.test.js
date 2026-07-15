const assert = require('node:assert/strict');
const { rankAssets, explainComparison, explainRankPosition } = require('../frontend/js/asset-ranking.js');

function asset(id, rawROI, profit, extra = {}) {
  return Object.assign({ id, name: id, status: 'active', rawROI, profit }, extra);
}

function ids(rows) {
  return rows.map(row => row.id);
}

function assertNoOverlap(result) {
  const topIds = new Set(ids(result.top));
  result.bottom.forEach(row => assert.equal(topIds.has(row.id), false));
  if (result.worst) assert.notEqual(result.best.id, result.worst.id);
}

{
  const result = rankAssets([asset('A', 10, 100)]);
  assert.equal(result.best.id, 'A');
  assert.equal(result.worst, null);
  assert.deepEqual(ids(result.top), ['A']);
  assert.deepEqual(result.bottom, []);
}

for (const count of [2, 3, 4, 5, 10]) {
  const rows = Array.from({ length: count }, (_, index) =>
    asset(`A${String(index + 1).padStart(2, '0')}`, count - index, (count - index) * 100)
  );
  const result = rankAssets(rows);
  assert.equal(result.best.id, 'A01');
  assert.equal(result.worst.id, `A${String(count).padStart(2, '0')}`);
  assertNoOverlap(result);
  assert.equal(result.top.length, Math.min(3, count));
  assert.equal(result.bottom.length, Math.min(3, Math.max(0, count - result.top.length)));
}

{
  const result = rankAssets([
    asset('negative', -10, -100),
    asset('zero', 0, 0),
    asset('positive', 10, 100)
  ]);
  assert.deepEqual(ids(result.ranked), ['positive', 'zero', 'negative']);
}

{
  const result = rankAssets([
    asset('valid-negative', -50, -500),
    asset('null-large-profit', null, 1000000),
    asset('null-small-profit', null, 10),
    asset('undefined-profit', undefined, 100)
  ]);
  assert.deepEqual(ids(result.ranked), [
    'valid-negative',
    'null-large-profit',
    'undefined-profit',
    'null-small-profit'
  ]);
  assert.equal(result.ranked[1].rawROI, null);
}

{
  const result = rankAssets([
    { id: 'formatted-only', status: 'active', roi: '99.9', profit: 1 },
    asset('raw', 1, 1)
  ]);
  assert.deepEqual(ids(result.ranked), ['raw', 'formatted-only']);
  assert.equal(result.ranked[1].rawROI, null);
}

{
  const result = rankAssets([
    asset('C', 12.345, 100),
    asset('A', 12.345, 100),
    asset('B', 12.345, 100),
    asset('higher-profit', 12.345, 101)
  ]);
  assert.deepEqual(ids(result.ranked), ['higher-profit', 'A', 'B', 'C']);
  assert.equal(result.ranked[1].rawROI, 12.345);
}

{
  const result = rankAssets([
    asset('sold', 30, 300, { status: 'sold' }),
    asset('active', 20, 200),
    asset('archived', 100, 1000, { status: 'archived' }),
    asset('inactive', 90, 900, { status: 'inactive' }),
    asset('deleted', 80, 800, { status: 'deleted' }),
    asset('hidden', 70, 700, { hidden: true })
  ]);
  assert.deepEqual(ids(result.ranked), ['sold', 'active']);
}

{
  const result = rankAssets([asset('eligible', 10, 10), asset('missing-performance', 99, 99, { rankingEligible: false })]);
  assert.deepEqual(ids(result.ranked), ['eligible']);
}

{
  const original = [asset('B', 1, 1), asset('A', 2, 2)];
  const firstObject = original[0];
  const result = rankAssets(original);
  assert.deepEqual(ids(original), ['B', 'A']);
  assert.equal(original[0], firstObject);
  assert.deepEqual(ids(result.ranked), ['A', 'B']);
  assert.notEqual(result.ranked[1], original[0]);
}

{
  const roiDecision = explainComparison(
    asset('higher-roi', 20, 10),
    asset('lower-roi', 10, 100000)
  );
  assert.equal(roiDecision.decidedBy, 'ROI');
  assert.equal(roiDecision.order < 0, true);

  const profitDecision = explainComparison(
    asset('higher-profit', null, 20),
    asset('lower-profit', null, 10)
  );
  assert.equal(profitDecision.decidedBy, 'Profit');
  assert.equal(profitDecision.reason, 'ROI unavailable → Profit fallback');

  const idDecision = explainComparison(
    asset('A', 10, 10),
    asset('B', 10, 10)
  );
  assert.equal(idDecision.decidedBy, 'Asset ID');

  const ranked = rankAssets([
    asset('B', null, 10),
    asset('A', null, 20)
  ]).ranked;
  assert.equal(explainRankPosition(ranked, 1).reason, 'ROI unavailable → Profit fallback');
}

console.log('asset-ranking tests passed');
