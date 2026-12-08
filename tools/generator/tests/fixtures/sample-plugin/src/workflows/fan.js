import { batchByChars } from '../fragments/merge.js';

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
