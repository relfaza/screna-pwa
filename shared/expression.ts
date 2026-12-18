import type { RulePremise } from './types';

const OP_SYMBOL: Record<string, string> = {
  GTE: '≥',
  GT: '>',
  LTE: '≤',
  LT: '<',
  NEQ: '≠',
};

function formatPremise(p: RulePremise): string {
  const op = (p.operator || 'EQ').toUpperCase();
  const val = String(p.value).toLowerCase();
  if (op === 'EQ' && val === 'true') return p.factCode;
  if (op === 'EQ' && val === 'false') return `¬${p.factCode}`;
  if (op === 'NEQ' && val === 'true') return `¬${p.factCode}`;
  if (op === 'NEQ' && val === 'false') return p.factCode;
  if (op === 'EQ') return `${p.factCode} = ${p.value}`;
  return `${p.factCode} ${OP_SYMBOL[op] ?? op} ${p.value}`;
}

/**
 * Menyusun ekspresi logika yang mudah dibaca dari premis CNF:
 * premis dalam clauseGroup yang sama digabung OR (∨), antar-group digabung AND (∧).
 */
export function formatExpression(premises: RulePremise[]): string {
  const groups = new Map<number, RulePremise[]>();
  for (const p of premises) {
    const g = p.clauseGroup || 1;
    groups.set(g, [...(groups.get(g) ?? []), p]);
  }
  const parts = [...groups.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, ps]) => {
      const inner = ps.map(formatPremise).join(' ∨ ');
      return ps.length > 1 && groups.size > 1 ? `(${inner})` : inner;
    });
  return parts.join(' ∧ ');
}

export const KNOWN_OPERATORS = ['EQ', 'NEQ', 'GTE', 'GT', 'LTE', 'LT'] as const;

/** Fakta yang dikenali mesin inferensi. */
export function isKnownFactCode(code: string): boolean {
  return (
    /^G(0[1-9]|1\d|20)$/.test(code) ||
    /^P0[1-5]$/.test(code) ||
    /^T[1-3]$/.test(code) ||
    /^F0[1-3]$/.test(code) ||
    code === 'NO_DIAGNOSIS' ||
    code === 'NO_RED_FLAG'
  );
}
