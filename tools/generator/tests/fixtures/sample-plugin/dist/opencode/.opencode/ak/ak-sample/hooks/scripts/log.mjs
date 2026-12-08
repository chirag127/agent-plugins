// Appends one line per hook event to a log in the plugin data folder. Warn-only; never blocks.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.env.CLAUDE_PLUGIN_DATA || process.env.PLUGIN_DATA || '.';
let input = '';
process.stdin.on('data', d => (input += d));
process.stdin.on('end', () => {
  const event = (() => {
    try {
      return JSON.parse(input).hook_event_name ?? 'unknown';
    } catch {
      return 'unparsed';
    }
  })();
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(path.join(dir, 'events.log'), `${event}\n`);
});
