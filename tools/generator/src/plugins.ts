// Finds plugin folders in a marketplace checkout.
import fs from 'node:fs';
import path from 'node:path';

/** Folders under <root>/plugins that hold a .claude-plugin/plugin.json, sorted by name. */
export function listPluginDirs(marketplaceRoot: string): string[] {
  const pluginsDir = path.join(path.resolve(marketplaceRoot), 'plugins');
  if (!fs.existsSync(pluginsDir)) return [];
  return fs
    .readdirSync(pluginsDir, { withFileTypes: true })
    .filter(e => e.isDirectory() && fs.existsSync(path.join(pluginsDir, e.name, '.claude-plugin', 'plugin.json')))
    .map(e => path.join(pluginsDir, e.name))
    .sort((a, b) => a.localeCompare(b));
}
