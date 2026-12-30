<script lang="ts">
  import { untrack } from 'svelte';
  import type { KbVersionDetail, RuleUpsertRequest } from '../../../shared/api';
  import type { KnowledgeBase, RuleDefinition, RulePremise, RuleType } from '../../../shared/types';
  import {
    RULE_TYPE_HUMAN,
    buildHumanLookup,
    formatRuleSentence,
  } from '../../../shared/clinicalLabels';
  import { api, errorMessage } from '../../lib/api';

  interface Props {
    versi: number;
    kb: KnowledgeBase;
    rule?: RuleDefinition | null;
    defaultSymptomCode?: string | null;
    onclose: () => void;
    onsaved: (detail: KbVersionDetail, isEdit: boolean) => void;
  }

  let { versi, kb, rule = null, defaultSymptomCode = null, onclose, onsaved }: Props = $props();

  const initial = untrack(() => $state.snapshot(rule));
  const initialSym = untrack(() => defaultSymptomCode);
  const initialDiseaseCode = untrack(() => kb.diseases[0]?.code ?? 'P01');
  const initialFallbackSymptom = untrack(() => kb.symptoms.find((s) => !s.isRedFlag)?.code ?? 'G01');
  const lookup = $derived(buildHumanLookup(kb.symptoms, kb.diseases, kb.triageLevels));

  interface ConditionRow {
    factCode: string;
    mode: 'YES' | 'NO' | 'GTE' | 'GT' | 'LTE' | 'LT';
    days: number;
  }

  interface ConditionGroup {
    id: number;
    items: ConditionRow[];
  }

  function toGroups(premises: RulePremise[] | undefined): ConditionGroup[] {
    if (!premises || premises.length === 0) {
      return [
        {
          id: 1,
          items: [
            {
              factCode: initialSym ?? initialFallbackSymptom,
              mode: 'YES',
              days: 7,
            },
          ],
        },
      ];
    }
    const map = new Map<number, ConditionRow[]>();
    for (const p of premises) {
      const g = p.clauseGroup || 1;
      const op = (p.operator || 'EQ').toUpperCase();
      const val = String(p.value).trim().toLowerCase();
      const isDuration = p.factCode.toUpperCase() === 'F01';
      let mode: ConditionRow['mode'] = 'YES';
      if (isDuration) {
        if (op === 'GT' || op === 'LTE' || op === 'LT' || op === 'GTE') mode = op;
        else mode = 'GTE';
      } else {
        mode = (op === 'EQ' && val === 'false') || (op === 'NEQ' && val === 'true') ? 'NO' : 'YES';
      }
      const list = map.get(g) ?? [];
      list.push({
        factCode: p.factCode.toUpperCase(),
        mode,
        days: isDuration ? Math.max(0, Math.round(Number(p.value) || 0)) : 7,
      });
      map.set(g, list);
    }
    return [...map.entries()].sort(([a], [b]) => a - b).map(([id, items]) => ({ id, items }));
  }

  let type = $state<RuleType>(initial?.type ?? 'DIAGNOSIS');
  let priority = $state(initial?.priority ?? (initial?.type === 'RED_FLAG' ? 1 : 3));
  let conclusion = $state(
    initial?.conclusion ?? (initial?.type === 'RED_FLAG' ? 'T1' : initialDiseaseCode)
  );
  let conclusionLabel = $state(initial?.conclusionLabel ?? '');
  let explanation = $state(initial?.explanation ?? '');
  let confidencePct = $state(
    initial?.cfPakar !== undefined && initial?.cfPakar !== null
      ? Math.round(initial.cfPakar * 100)
      : 80
  );
  let groups = $state<ConditionGroup[]>(toGroups(initial?.premises));
  let saving = $state(false);
  let error = $state<string | null>(null);

  const conclusionOptions = $derived(
    type === 'DIAGNOSIS'
      ? kb.diseases.map((d) => ({ value: d.code, label: d.name }))
      : kb.triageLevels.map((t) => ({ value: t.code, label: t.name }))
  );

  const factOptionGroups = $derived([
    {
      label: 'Tanda Bahaya Darurat',
      items: kb.symptoms.filter((s) => s.isRedFlag).map((s) => ({ code: s.code, label: s.label })),
    },
    {
      label: 'Keluhan & Gejala Pasien',
      items: kb.symptoms.filter((s) => !s.isRedFlag).map((s) => ({ code: s.code, label: s.label })),
    },
    {
      label: 'Konteks Pasien',
      items: [
        { code: 'F01', label: 'Lama keluhan (hari)' },
        { code: 'F02', label: 'Termasuk kelompok rentan' },
        { code: 'F03', label: 'Memiliki tanda waspada tambahan' },
      ],
    },
    {
      label: 'Kondisi Dugaan yang Terdeteksi',
      items: kb.diseases.map((d) => ({ code: d.code, label: `Dugaan ${d.name}` })),
    },
    {
      label: 'Kondisi Khusus',
      items: [
        { code: 'NO_DIAGNOSIS', label: 'Belum mengarah ke kondisi spesifik' },
        { code: 'NO_RED_FLAG', label: 'Tidak ada tanda bahaya darurat' },
      ],
    },
  ]);

  const flatPremises = $derived.by((): RulePremise[] => {
    const out: RulePremise[] = [];
    groups.forEach((grp, idx) => {
      const clauseGroup = idx + 1;
      for (const row of grp.items) {
        if (row.factCode === 'F01') {
          out.push({
            clauseGroup,
            factCode: 'F01',
            operator: row.mode === 'YES' || row.mode === 'NO' ? 'GTE' : row.mode,
            value: String(Math.max(0, Math.min(365, Math.round(Number(row.days) || 0)))),
          });
        } else {
          out.push({
            clauseGroup,
            factCode: row.factCode,
            operator: 'EQ',
            value: row.mode === 'NO' ? 'false' : 'true',
          });
        }
      }
    });
    return out;
  });

  const previewIf = $derived(formatRuleSentence(flatPremises, lookup));
  const previewThen = $derived(
    conclusionOptions.find((o) => o.value === conclusion)?.label ?? conclusionLabel ?? 'Hasil penanganan'
  );

  function handleTypeChange() {
    if (type === 'RED_FLAG') {
      conclusion = 'T1';
      priority = 1;
    } else if (type === 'DIAGNOSIS') {
      if (!kb.diseases.some((d) => d.code === conclusion)) conclusion = kb.diseases[0]?.code ?? 'P01';
      if (priority < 2) priority = 2;
    } else {
      if (!['T1', 'T2', 'T3'].includes(conclusion)) conclusion = type === 'DEFAULT' ? 'T3' : 'T2';
      if (priority < 3) priority = 4;
    }
  }

  function handleFactChange(row: ConditionRow) {
    if (row.factCode === 'F01') {
      row.mode = 'GTE';
      row.days = 14;
    } else if (row.mode !== 'YES' && row.mode !== 'NO') {
      row.mode = 'YES';
    }
  }

  function addGroup() {
    const nextId = Math.max(0, ...groups.map((g) => g.id)) + 1;
    const fallbackCode = kb.symptoms.find((s) => !s.isRedFlag)?.code ?? 'G01';
    groups = [...groups, { id: nextId, items: [{ factCode: fallbackCode, mode: 'YES', days: 7 }] }];
  }

  function addItemToGroup(gIdx: number) {
    const fallbackCode = kb.symptoms.find((s) => !s.isRedFlag)?.code ?? 'G01';
    groups[gIdx].items = [...groups[gIdx].items, { factCode: fallbackCode, mode: 'YES', days: 7 }];
  }

  function removeItemFromGroup(gIdx: number, rIdx: number) {
    if (groups[gIdx].items.length > 1) {
      groups[gIdx].items = groups[gIdx].items.filter((_, i) => i !== rIdx);
    } else if (groups.length > 1) {
      groups = groups.filter((_, i) => i !== gIdx);
    }
  }

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (saving) return;
    error = null;
    if (!explanation.trim()) {
      error = 'Tuliskan alasan singkat yang akan ditampilkan ke pasien saat aturan ini terpenuhi.';
      return;
    }
    saving = true;
    const autoLabel = conclusionLabel.trim() || previewThen;
    const body: RuleUpsertRequest = {
      type,
      priority: Number(priority),
      conclusion,
      conclusionLabel: autoLabel,
      explanation: explanation.trim(),
      premises: flatPremises,
      expression: initial?.expression,
      cfPakar: type === 'DIAGNOSIS' ? Math.max(0, Math.min(1, Math.round(confidencePct) / 100)) : null,
    };
    try {
      const updated = initial
        ? await api.put<KbVersionDetail>(`/api/kb-admin/versions/${versi}/rules/${initial.code}`, body)
        : await api.post<KbVersionDetail>(`/api/kb-admin/versions/${versi}/rules`, body);
      onsaved(updated, Boolean(initial));
    } catch (err) {
      error = errorMessage(err);
    } finally {
      saving = false;
    }
  }
</script>

<div
  class="backdrop"
  role="presentation"
  onclick={(e) => {
    if (e.target === e.currentTarget && !saving) onclose();
  }}
>
  <div class="modal-shell" role="dialog" aria-modal="true" aria-labelledby="clinical-rule-title">
    <form class="modal-form" onsubmit={save}>
      <header class="modal-head">
        <div>
          <h3 id="clinical-rule-title">{initial ? 'Sunting Logika Penentuan' : 'Tambah Logika Penentuan Baru'}</h3>
          <p class="modal-sub">Susun syarat dengan bahasa klinis. Perubahan akan diuji keamanan sebelum bisa diterbitkan.</p>
        </div>
        <button type="button" class="close-btn" aria-label="Tutup dialog" onclick={onclose} disabled={saving}>&times;</button>
      </header>

      <div class="preview-card">
        <div class="prev-row">
          <span class="prev-tag if-tag">JIKA</span>
          <p>{previewIf}</p>
        </div>
        <div class="prev-row">
          <span class="prev-tag then-tag">MAKA</span>
          <p>
            <strong>{previewThen}</strong>
            {#if type === 'DIAGNOSIS'}
              <span class="prev-cf">keyakinan pakar {confidencePct}%</span>
            {/if}
          </p>
        </div>
      </div>

      <div class="grid-2">
        <label class="field">
          <span>Tujuan Aturan</span>
          <select bind:value={type} onchange={handleTypeChange}>
            {#each Object.entries(RULE_TYPE_HUMAN) as [key, meta] (key)}
              <option value={key}>{meta.title}</option>
            {/each}
          </select>
        </label>

        <label class="field">
          <span>Hasil yang Ditentukan</span>
          <select bind:value={conclusion} disabled={type === 'RED_FLAG'}>
            {#each conclusionOptions as opt (opt.value)}
              <option value={opt.value}>{opt.label}</option>
            {/each}
          </select>
        </label>
      </div>

      <div class="grid-2">
        <label class="field">
          <span>Urutan Pemeriksaan (1 = paling dulu)</span>
          <input type="number" min="1" max="9" bind:value={priority} disabled={type === 'RED_FLAG'} />
        </label>

        {#if type === 'DIAGNOSIS'}
          <label class="field">
            <span>Bobot Keyakinan Pakar ({confidencePct}%)</span>
            <div class="slider-row">
              <input type="range" min="20" max="100" step="5" bind:value={confidencePct} />
              <span class="pct-pill">{confidencePct}%</span>
            </div>
          </label>
        {:else}
          <label class="field">
            <span>Label Ringkas Hasil</span>
            <input
              type="text"
              placeholder="Contoh: Perlu Konsultasi Dokter (keluhan berkepanjangan)"
              bind:value={conclusionLabel}
            />
          </label>
        {/if}
      </div>

      {#if type === 'DIAGNOSIS'}
        <label class="field">
          <span>Label Ringkas Hasil (Opsional)</span>
          <input
            type="text"
            placeholder="Kosongkan untuk memakai nama kondisi"
            bind:value={conclusionLabel}
          />
        </label>
      {/if}

      <div class="conditions-block">
        <div class="cond-head">
          <div>
            <strong>Syarat Penentuan</strong>
            <span>Semua kelompok wajib terpenuhi (DAN). Di dalam satu kelompok, cukup salah satu saja (ATAU).</span>
          </div>
          <button type="button" class="btn-soft sm" onclick={addGroup}>+ Tambah Kelompok (DAN)</button>
        </div>

        <div class="groups-stack">
          {#each groups as grp, gIdx (grp.id)}
            {#if gIdx > 0}
              <div class="logic-divider"><span>DAN</span></div>
            {/if}
            <div class="group-card">
              <div class="group-card-head">
                <span>Kelompok Syarat #{gIdx + 1}</span>
                <button type="button" class="mini-link" onclick={() => addItemToGroup(gIdx)}>
                  + Pilihan lain (ATAU)
                </button>
              </div>
              <div class="rows-stack">
                {#each grp.items as row, rIdx (rIdx)}
                  {#if rIdx > 0}
                    <span class="or-pill">ATAU</span>
                  {/if}
                  <div class="cond-row">
                    <select bind:value={row.factCode} onchange={() => handleFactChange(row)}>
                      {#each factOptionGroups as fg (fg.label)}
                        <optgroup label={fg.label}>
                          {#each fg.items as item (item.code)}
                            <option value={item.code}>{item.label}</option>
                          {/each}
                        </optgroup>
                      {/each}
                    </select>

                    {#if row.factCode === 'F01'}
                      <select bind:value={row.mode}>
                        <option value="GTE">minimal</option>
                        <option value="GT">lebih dari</option>
                        <option value="LTE">paling lama</option>
                        <option value="LT">kurang dari</option>
                      </select>
                      <div class="days-input">
                        <input type="number" min="0" max="365" bind:value={row.days} />
                        <span>hari</span>
                      </div>
                    {:else}
                      <select bind:value={row.mode}>
                        <option value="YES">dialami / ya</option>
                        <option value="NO">tidak dialami</option>
                      </select>
                      <span class="spacer-dash"></span>
                    {/if}

                    <button
                      type="button"
                      class="remove-row-btn"
                      aria-label="Hapus syarat"
                      disabled={groups.length === 1 && grp.items.length === 1}
                      onclick={() => removeItemFromGroup(gIdx, rIdx)}
                    >
                      &times;
                    </button>
                  </div>
                {/each}
              </div>
            </div>
          {/each}
        </div>
      </div>

      <label class="field">
        <span>Alasan Klinis untuk Pasien</span>
        <textarea
          rows="2"
          required
          placeholder="Jelaskan dalam bahasa awam mengapa hasil ini diberikan..."
          bind:value={explanation}
        ></textarea>
      </label>

      {#if error}
        <div class="error-box" role="alert">{error}</div>
      {/if}

      <footer class="modal-foot">
        <button type="button" class="btn-outline" onclick={onclose} disabled={saving}>Batal</button>
        <button type="submit" class="btn-primary" disabled={saving}>
          {saving ? 'Menyimpan...' : 'Simpan Logika'}
        </button>
      </footer>
    </form>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.45);
    backdrop-filter: blur(8px);
    display: grid;
    place-items: center;
    padding: 1rem;
    z-index: 60;
    overflow-y: auto;
  }

  .modal-shell {
    width: min(760px, 100%);
    max-height: 92vh;
    overflow-y: auto;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 24px;
    padding: 1.5rem;
    box-shadow: 0 28px 70px rgba(15, 23, 42, 0.28);
  }

  .modal-form {
    display: flex;
    flex-direction: column;
    gap: 1.05rem;
  }

  .modal-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
  }

  .modal-head h3 {
    margin: 0 0 0.2rem;
    font-size: 1.15rem;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  .modal-sub {
    margin: 0;
    font-size: 0.82rem;
    color: var(--screna-text-secondary);
  }

  .close-btn {
    border: none;
    background: var(--screna-surface-2);
    color: var(--screna-text-secondary);
    width: 34px;
    height: 34px;
    border-radius: 999px;
    font-size: 1.3rem;
    cursor: pointer;
    flex-shrink: 0;
  }

  .preview-card {
    background: var(--screna-accent-soft);
    border: 1px solid var(--screna-accent-border);
    border-radius: 16px;
    padding: 0.9rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .prev-row {
    display: flex;
    align-items: flex-start;
    gap: 0.65rem;
  }

  .prev-row p {
    margin: 0.08rem 0 0;
    font-size: 0.86rem;
    line-height: 1.45;
    color: var(--screna-text);
  }

  .prev-tag {
    flex-shrink: 0;
    min-width: 54px;
    text-align: center;
    padding: 0.2rem 0.48rem;
    border-radius: 8px;
    font-size: 0.7rem;
    font-weight: 800;
    letter-spacing: 0.04em;
  }

  .if-tag {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .then-tag {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .prev-cf {
    display: inline-block;
    margin-left: 0.45rem;
    font-size: 0.74rem;
    font-weight: 700;
    padding: 0.1rem 0.48rem;
    border-radius: 999px;
    background: var(--screna-surface);
    color: var(--screna-primary);
  }

  .grid-2 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.85rem;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.34rem;
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--screna-text);
  }

  .slider-row {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-height: 40px;
  }

  .slider-row input[type='range'] {
    flex: 1;
    padding: 0;
    border: none;
    background: transparent;
  }

  .pct-pill {
    min-width: 50px;
    text-align: center;
    padding: 0.24rem 0.5rem;
    border-radius: 999px;
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    font-size: 0.8rem;
    font-weight: 800;
  }

  .conditions-block {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 18px;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .cond-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .cond-head strong {
    display: block;
    font-size: 0.9rem;
  }

  .cond-head span {
    display: block;
    font-size: 0.76rem;
    color: var(--screna-text-secondary);
  }

  .groups-stack {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .logic-divider {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .logic-divider span {
    padding: 0.14rem 0.65rem;
    border-radius: 999px;
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    font-size: 0.68rem;
    font-weight: 800;
  }

  .group-card {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 14px;
    padding: 0.8rem 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .group-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.76rem;
    font-weight: 700;
    color: var(--screna-text-secondary);
  }

  .mini-link {
    border: none;
    background: none;
    color: var(--screna-primary);
    font: 700 0.76rem var(--screna-font);
    cursor: pointer;
  }

  .rows-stack {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .or-pill {
    align-self: flex-start;
    padding: 0.08rem 0.48rem;
    border-radius: 999px;
    background: var(--t2-latar);
    color: var(--t2-teks);
    font-size: 0.66rem;
    font-weight: 800;
  }

  .cond-row {
    display: grid;
    grid-template-columns: 1.8fr 1fr 0.9fr 34px;
    gap: 0.45rem;
    align-items: center;
  }

  .days-input {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.78rem;
    color: var(--screna-text-secondary);
  }

  .days-input input {
    width: 100%;
  }

  .remove-row-btn {
    width: 32px;
    height: 32px;
    border-radius: 10px;
    border: none;
    background: var(--t1-latar);
    color: var(--t1-teks);
    font-size: 1.05rem;
    cursor: pointer;
  }

  .remove-row-btn:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }

  .error-box {
    padding: 0.75rem 0.95rem;
    border-radius: 12px;
    background: var(--t1-latar);
    border: 1px solid var(--t1-garis);
    color: var(--t1-teks);
    font-size: 0.84rem;
    font-weight: 600;
  }

  .modal-foot {
    display: flex;
    justify-content: flex-end;
    gap: 0.6rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--garis-lembut);
  }

  .btn-outline,
  .btn-soft,
  .btn-primary {
    min-height: 40px;
    padding: 0.5rem 1.05rem;
    border-radius: 999px;
    font: 700 0.83rem/1 var(--screna-font);
    cursor: pointer;
  }

  .btn-outline {
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
  }

  .btn-soft {
    border: 1px solid var(--screna-accent-border);
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .btn-primary {
    border: none;
    background: var(--screna-primary-gradient);
    color: #ffffff;
  }

  .btn-soft.sm {
    min-height: 32px;
    padding: 0.32rem 0.8rem;
    font-size: 0.76rem;
  }

  .btn-outline:disabled,
  .btn-primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  @media (max-width: 680px) {
    .grid-2,
    .cond-row {
      grid-template-columns: 1fr;
    }
    .spacer-dash {
      display: none;
    }
  }
</style>
