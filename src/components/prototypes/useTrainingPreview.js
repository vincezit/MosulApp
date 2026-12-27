import { useMemo, useState } from 'react';
import { initialTraining, simulateTraining } from './trainingSimulation.js';

export function useTrainingPreview(gender) {
  const [enabled, setEnabled] = useState(false);
  const [config, setConfig] = useState(initialTraining);
  const result = useMemo(() => enabled ? simulateTraining(config, gender) : null, [enabled, config, gender]);
  return { enabled, setEnabled, config, setConfig, result };
}
