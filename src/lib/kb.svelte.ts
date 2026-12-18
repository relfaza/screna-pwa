import type { KnowledgeBase } from '../../shared/types';
import { api } from './api';

/** Cache basis pengetahuan aktif (pertanyaan, edukasi, label fakta). */
export const kbState = $state<{ kb: KnowledgeBase | null }>({ kb: null });

export async function loadKb(force = false): Promise<KnowledgeBase> {
  if (!kbState.kb || force) kbState.kb = await api.get<KnowledgeBase>('/api/kb');
  return kbState.kb;
}

/** Label manusiawi untuk kode fakta (G/P/F/T) pada jejak inferensi. */
export function factLabel(code: string): string {
  if (code.startsWith('¬')) {
    const base = code.slice(1);
    if (base === 'F02') return 'Bukan kelompok rentan';
    if (base === 'F03') return 'Tanpa tanda waspada';
    return `Tidak: ${factLabel(base)}`;
  }
  const kb = kbState.kb;
  if (code === 'F01') return 'Durasi gejala';
  if (code === 'F02') return 'Kelompok rentan';
  if (code === 'F03') return 'Tanda waspada';
  if (code === 'NO_DIAGNOSIS') return 'Tidak ada dugaan';
  if (code === 'NO_RED_FLAG') return 'Tidak ada red flag';
  if (!kb) return code;
  return (
    kb.symptoms.find((s) => s.code === code)?.label ??
    kb.diseases.find((d) => d.code === code)?.name ??
    kb.triageLevels.find((t) => t.code === code)?.name ??
    code
  );
}
