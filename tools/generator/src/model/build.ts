// Builds and normalizes the neutral PluginModel, enforcing generator invariants.
import { readClaudePlugin } from '../read/plugin.ts';
import type { PluginModel } from '../types.ts';

export interface BuildModelOptions {
  /** Reject non-async hook handlers instead of coercing them with a warning. */
  strictAsyncHooks?: boolean;
}

/**
 * Load a Claude Code plugin into the neutral model and enforce shared invariants:
 * - Every hook handler is marked async: true (warn or throw if source omitted it).
 * - Sensitive userConfig options must never have non-empty literal defaults.
 */
export function buildPluginModel(pluginRootDir: string, options: BuildModelOptions = {}): PluginModel {
  const model = readClaudePlugin(pluginRootDir);

  // Enforce async-only hook invariant across all hook handlers.
  for (const [eventName, groups] of Object.entries(model.hooks)) {
    for (const group of groups) {
      for (const handler of group.hooks) {
        if (handler.async !== true) {
          const msg = `Hook handler in ${eventName} (${handler.command ?? handler.type}) is not marked async: true.`;
          if (options.strictAsyncHooks) {
            throw new Error(msg);
          }
          model.warnings.push(`${msg} Coerced to async: true in generated outputs.`);
          handler.async = true;
        }
      }
    }
  }

  // Never allow sensitive userConfig fields to carry hardcoded default values.
  for (const opt of Object.values(model.manifest.userConfig)) {
    if (opt.sensitive && opt.default !== undefined && opt.default !== '') {
      throw new Error(
        `Sensitive userConfig option "${opt.key}" in plugin "${model.manifest.name}" must not declare a non-empty default.`,
      );
    }
  }

  return model;
}
