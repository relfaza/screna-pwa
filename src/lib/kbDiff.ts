import type { KbVersionDetail } from '../../shared/api';
import {
  buildHumanLookup,
  cleanTechnicalCodes,
  factHumanName,
  formatConclusionHuman,
  formatRuleSentence,
  formatTriageRangeHuman,
} from '../../shared/clinicalLabels';
import { CATEGORY_LABEL, PAIN_REGION_LABEL, RULE_TYPE_LABEL } from './kbLabels';

export type ChangeKind = 'tambah' | 'hapus' | 'ubah';

export interface ListItemChange {
  text: string;
  state: 'sama' | 'tambah' | 'hapus';
}

export interface FieldChange {
  field: string;
  before: string;
  after: string;
  /** Untuk daftar teks: perubahan per butir, agar peninjau langsung melihat butir yang baru/dihapus. */
  items?: ListItemChange[];
  reordered?: boolean;
}

function isTextList(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

function fieldChange(field: string, b: unknown, a: unknown): FieldChange {
  const change: FieldChange = { field, before: show(b), after: show(a) };
  if (isTextList(a) && isTextList(b)) {
    const old = new Set(b);
    const now = new Set(a);
    change.items = [
      ...a.map((text) => ({ text, state: old.has(text) ? ('sama' as const) : ('tambah' as const) })),
      ...b.filter((text) => !now.has(text)).map((text) => ({ text, state: 'hapus' as const })),
    ];
    change.reordered = change.items.every((i) => i.state === 'sama');
  }
  return change;
}

export interface KbChange {
  area: string;
  code: string;
  title: string;
  kind: ChangeKind;
  fields: FieldChange[];
}

type Content = Pick<KbVersionDetail, 'symptoms' | 'diseases' | 'triageLevels' | 'contextFacts' | 'rules' | 'disclaimer'>;
type FieldSpec<T> = [label: string, get: (x: T) => unknown];

function show(v: unknown): string {
  if (v === null || v === undefined || v === '') return '-';
  if (Array.isArray(v)) {
    return v.length
      ? v.map((x) => `- ${typeof x === 'string' ? cleanTechnicalCodes(x) : JSON.stringify(x)}`).join('\n')
      : '-';
  }
  if (typeof v === 'boolean') return v ? 'Ya' : 'Tidak';
  return cleanTechnicalCodes(String(v));
}

function compare<T extends { code: string }>(
  area: string,
  before: T[],
  after: T[],
  title: (x: T) => string,
  fields: FieldSpec<T>[]
): KbChange[] {
  const out: KbChange[] = [];
  const old = new Map(before.map((x) => [x.code, x]));
  const now = new Map(after.map((x) => [x.code, x]));
  for (const [code, a] of now) {
    const b = old.get(code);
    if (!b) {
      out.push({
        area,
        code,
        title: title(a),
        kind: 'tambah',
        fields: fields.map(([field, get]) => fieldChange(field, isTextList(get(a)) ? [] : null, get(a))),
      });
      continue;
    }
    const changed = fields
      .filter(([, get]) => JSON.stringify(get(a)) !== JSON.stringify(get(b)))
      .map(([field, get]) => fieldChange(field, get(b), get(a)));
    if (changed.length) out.push({ area, code, title: title(a), kind: 'ubah', fields: changed });
  }
  for (const [code, b] of old) {
    if (!now.has(code)) out.push({ area, code, title: title(b), kind: 'hapus', fields: [] });
  }
  return out.sort((x, y) => x.title.localeCompare(y.title, 'id'));
}

/** Daftar perubahan isi klinis dari versi acuan (biasanya versi terbit) ke versi yang ditinjau. */
export function diffKb(base: Content, next: Content): KbChange[] {
  const cats = (xs: string[]) => xs.map((c) => CATEGORY_LABEL[c] ?? cleanTechnicalCodes(c));
  const lookup = buildHumanLookup(
    [...base.symptoms, ...next.symptoms],
    [...base.diseases, ...next.diseases],
    [...base.triageLevels, ...next.triageLevels],
    [...base.contextFacts, ...next.contextFacts]
  );

  return [
    ...compare('Gejala', base.symptoms, next.symptoms, (s) => s.label, [
      ['Pertanyaan', (s) => s.question],
      ['Label', (s) => s.label],
      ['Penjelasan', (s) => s.explanation],
      ['Tanda bahaya', (s) => s.isRedFlag],
      ['Ditanyakan untuk', (s) => cats(s.complaintCategories)],
      ['Lokasi nyeri', (s) => (s.painRegion ? PAIN_REGION_LABEL[s.painRegion] ?? s.painRegion : null)],
    ]),
    ...compare('Penyakit & edukasi', base.diseases, next.diseases, (d) => d.name, [
      ['Nama', (d) => d.name],
      ['Deskripsi singkat', (d) => d.shortDescription],
      ['Rentang penanganan', (d) => formatTriageRangeHuman(d.triageRange)],
      ['Gejala terkait', (d) => d.relatedSymptoms.map((c) => factHumanName(c, lookup))],
      ['Yang dapat dilakukan', (d) => d.educationDo],
      ['Yang perlu dihindari', (d) => d.educationAvoid],
      ['Segera ke dokter bila', (d) => d.educationSeeDoctor],
    ]),
    ...compare('Penanganan', base.triageLevels, next.triageLevels, (t) => t.name, [
      ['Nama', (t) => t.name],
      ['Kapan bertindak', (t) => t.timeframe],
      ['Rekomendasi', (t) => t.recommendation],
      ['Pengingat (jam)', (t) => t.reminderHours],
      ['Hindari dulu', (t) => t.dontList ?? []],
    ]),
    ...compare('Syarat & konteks', base.contextFacts, next.contextFacts, (f) => f.label, [
      ['Label', (f) => f.label],
      ['Penjelasan', (f) => f.description],
      ['Pilihan cepat', (f) => (f.quickChips ?? []).map((c) => `${c.label} = ${c.value} hari`)],
    ]),
    ...compare(
      'Aturan',
      base.rules,
      next.rules,
      (r) => `${RULE_TYPE_LABEL[r.type] ?? r.type} -> ${formatConclusionHuman(r, lookup)}`,
      [
        ['Jenis', (r) => RULE_TYPE_LABEL[r.type] ?? r.type],
        ['Urutan', (r) => r.priority],
        ['Syarat', (r) => formatRuleSentence(r.premises, lookup)],
        ['Hasil', (r) => formatConclusionHuman(r, lookup)],
        ['Label hasil', (r) => cleanTechnicalCodes(r.conclusionLabel)],
        ['Penjelasan', (r) => cleanTechnicalCodes(r.explanation)],
      ]
    ),
    ...(base.disclaimer !== next.disclaimer
      ? [
          {
            area: 'Disclaimer',
            code: '-',
            title: 'Teks disclaimer',
            kind: 'ubah' as const,
            fields: [{ field: 'Teks', before: base.disclaimer, after: next.disclaimer }],
          },
        ]
      : []),
  ];
}
