const FITDANCE_SENSITIVE_INJURY_REGIONS = [
  'joelho',
  'joelhos',
  'knee',
  'tornozelo',
  'tornozelos',
  'ankle',
  'panturrilha',
  'panturrilhas',
  'calf',
];

/** Dor ativa (severity >= 5) em joelho/tornozelo/panturrilha: sugere adaptar saltos e agachamentos. */
export function hasFitDanceSensitiveInjury(
  injuries: Array<{ region?: string; severity?: number; status?: string }> = []
): boolean {
  return injuries.some((inj) => {
    if (inj.status && inj.status !== 'active' && inj.status !== 'recovering') return false;
    if ((inj.severity ?? 0) < 5) return false;
    const reg = (inj.region || '').toLowerCase();
    return FITDANCE_SENSITIVE_INJURY_REGIONS.some((key) => reg.includes(key));
  });
}
