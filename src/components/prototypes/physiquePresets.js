import { MUSCLES } from '../../utils/avatar/muscleScores';
import { diagnosticProfiles } from '../../../avatar_pipeline/astra_handoff/morph_contract.json';

export function physiquePreset(name) {
  const config = diagnosticProfiles[name];
  return Object.fromEntries(MUSCLES.map(k => [k, Math.round(100 * (config[k] ?? config.all))]));
}
