// Registry of target emitters.
import type { EmitTarget, PluginModel, TargetEmitResult } from '../types.ts';
import { emitAgy } from './agy.ts';
import { emitCodex, emitCopilot, emitKilo, emitSkillsOnly } from './core.ts';
import { emitOpencode } from './opencode.ts';

export const EMITTERS: Record<EmitTarget, (model: PluginModel) => TargetEmitResult> = {
  opencode: emitOpencode,
  agy: emitAgy,
  codex: emitCodex,
  kilo: emitKilo,
  copilot: emitCopilot,
  skills: emitSkillsOnly,
};
