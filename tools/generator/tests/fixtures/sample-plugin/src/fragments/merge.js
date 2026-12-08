// Tree merge: split items into batches under a character budget.
export function batchByChars(items, budget) {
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
