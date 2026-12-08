// @inline-begin src/fragments/merge.js
// Tree merge: split items into batches under a character budget.
function batchByChars(items, budget) {
  const batches = [];
  let current = [];
  let size = 0;
  for (const item of items) {
    const len = JSON.stringify(item).length;
    if (current.length > 0 && size + len > budget) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(item);
    size += len;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}
// @inline-end src/fragments/merge.js

export const meta = {
  name: 'fan',
  description: 'Fan out over items, then merge the results in batches.',
  phases: [{ title: 'Work' }, { title: 'Merge' }],
};

const items = Array.isArray(args.items) ? args.items : [];
phase('Work');
const results = await parallel(items.map(item => () => agent(`Do the task for: ${item}`, { label: String(item) })));
phase('Merge');
const batches = batchByChars(results.filter(Boolean), 60000);
log(`merging ${batches.length} batch(es)`);
return { batches: batches.length };
