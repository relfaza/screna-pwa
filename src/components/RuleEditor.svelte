<script lang="ts">
  import type { KnowledgeBase, RuleDefinition, RulePremise, RuleType } from '../../shared/types';
  import type { KbVersionDetail, RuleUpsertRequest } from '../../shared/api';
  import { KNOWN_OPERATORS } from '../../shared/expression';
  import { RULE_TYPE_HUMAN, buildHumanLookup, formatRuleSentence } from '../../shared/clinicalLabels';
  import { untrack } from 'svelte';
  import { api, errorMessage } from '../lib/api';

  let {
    versi,
    kb,
    rule = null,
    onclose,
    onsaved,
  }: {
    versi: number;
    kb: KnowledgeBase;
    rule?: RuleDefinition | null;
    onclose: () => void;
    onsaved: (detail: KbVersionDetail) => void;
  } = $props();

  // Salinan lokal yang dapat diedit (snapshot props saat modal dibuka).
  const initial = untrack(() => $state.snapshot(rule));
  let type = $state<RuleType>(initial?.type ?? 'TRIAGE');
  let priority = $state(initial?.priority ?? 4);
  let conclusion = $state(initial?.conclusion ?? 'T2');
  let conclusionLabel = $state(initial?.conclusionLabel ?? '');
  let explanation = $state(initial?.explanation ?? '');
  let cfPakarInput = $state(initial?.cfPakar !== undefined ? String(initial.cfPakar) : '');
  let premises = $state<RulePremise[]>(
    initial?.premises.map((p) => ({ ...p })) ?? [{ clauseGroup: 1, factCode: 'G01', operator: 'EQ', value: 'true' }]
  );
  let error = $state<string | null>(null);
  let saving = $state(false);

  const lookup = $derived(
    buildHumanLookup(kb.symptoms, kb.diseases, kb.triageLevels, kb.contextFacts ?? [])
  );
  const preview = $derived(formatRuleSentence(premises, lookup));
  const conclusionOptions = $derived(
    type === 'DIAGNOSIS'
      ? kb.diseases.map((d) => ({ value: d.code, label: d.name }))
      : kb.triageLevels.map((t) => ({ value: t.code, label: t.name }))
  );

  const factGroups = $derived([
    { label: 'Gejala', items: [...kb.symptoms].sort((a, b) => a.label.localeCompare(b.label, 'id')).map((s) => ({ code: s.code, label: s.label })) },
    {
      label: 'Konteks',
      items: [
        { code: 'F01', label: 'Lama keluhan (hari)' },
        { code: 'F02', label: 'Termasuk kelompok rentan' },
        { code: 'F03', label: 'Memiliki tanda waspada tambahan' },
        { code: 'F04', label: 'Rutin memakai obat pereda nyeri tertentu' },
        ...(kb.contextFacts ?? [])
          .filter((f) => !['F01', 'F02', 'F03', 'F04'].includes(f.code.toUpperCase()))
          .map((f) => ({ code: f.code.toUpperCase(), label: f.label })),
      ],
    },
    { label: 'Dugaan penyakit', items: kb.diseases.map((d) => ({ code: d.code, label: d.name })) },
    { label: 'Penanganan', items: kb.triageLevels.map((t) => ({ code: t.code, label: t.name })) },
    {
      label: 'Khusus',
      items: [
        { code: 'NO_DIAGNOSIS', label: 'Belum mengarah ke kondisi spesifik' },
        { code: 'NO_RED_FLAG', label: 'Tidak ada tanda bahaya darurat' },
      ],
    },
  ]);

  function onTypeChange() {
    if (type === 'DIAGNOSIS' && !kb.diseases.some((d) => d.code === conclusion)) conclusion = kb.diseases[0].code;
    if (type !== 'DIAGNOSIS' && !/^T[1-3]$/.test(conclusion)) conclusion = type === 'RED_FLAG' ? 'T1' : 'T3';
    if (type === 'RED_FLAG') {
      conclusion = 'T1';
      priority = 1;
    }
  }

  function onFactChange(p: RulePremise) {
    if (p.factCode === 'F01') {
      if (!Number.isFinite(Number(p.value))) p.value = '14';
      if (p.operator === 'EQ') p.operator = 'GTE';
    } else {
      if (!['true', 'false'].includes(p.value)) p.value = 'true';
      if (!['EQ', 'NEQ'].includes(p.operator)) p.operator = 'EQ';
    }
  }

  function addPremise(newGroup: boolean) {
    const maxGroup = Math.max(0, ...premises.map((p) => p.clauseGroup));
    premises.push({ clauseGroup: newGroup ? maxGroup + 1 : Math.max(1, maxGroup), factCode: 'G01', operator: 'EQ', value: 'true' });
  }

  async function save(e: SubmitEvent) {
    e.preventDefault();
    saving = true;
    error = null;
    const parsedCf =
      type === 'DIAGNOSIS' && cfPakarInput.trim() !== ''
        ? Number(cfPakarInput.trim())
        : null;
    const body: RuleUpsertRequest = {
      type,
      priority: Number(priority),
      conclusion,
      conclusionLabel,
      explanation,
      premises: premises.map((p) => ({ ...p, clauseGroup: Number(p.clauseGroup), value: String(p.value) })),
      expression: initial?.expression,
      cfPakar: parsedCf,
    };
    try {
      const detail = initial
        ? await api.put<KbVersionDetail>(`/api/kb-admin/versions/${versi}/rules/${initial.code}`, body)
        : await api.post<KbVersionDetail>(`/api/kb-admin/versions/${versi}/rules`, body);
      onsaved(detail);
    } catch (err) {
      error = errorMessage(err);
    } finally {
      saving = false;
    }
  }
</script>

<div class="modal-backdrop" role="presentation">
  <form class="modal stack" onsubmit={save} aria-label="Editor aturan">
    <div class="row between">
      <h2 style="margin:0">{initial ? 'Ubah Logika Penentuan' : 'Aturan Baru'}</h2>
      <button type="button" class="btn ghost sm" onclick={onclose}>Tutup</button>
    </div>

    <div class="grid">
      <label class="field">
        Jenis
        <select bind:value={type} onchange={onTypeChange}>
          {#each Object.entries(RULE_TYPE_HUMAN) as [key, meta] (key)}
            <option value={key}>{meta.title}</option>
          {/each}
        </select>
      </label>
      <label class="field">
        Prioritas <span class="hint">1 = dieksekusi paling awal</span>
        <input type="number" min="1" max="9" bind:value={priority} />
      </label>
      <label class="field">
        Konklusi
        <select bind:value={conclusion} disabled={type === 'RED_FLAG'}>
          {#each conclusionOptions as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
        </select>
      </label>
      {#if type === 'DIAGNOSIS'}
        <label class="field">
          Bobot Keyakinan Pakar <span class="hint">0.0 sampai 1.0 (opsional, khusus dugaan)</span>
          <input type="number" min="0" max="1" step="0.05" placeholder="contoh: 0.80" bind:value={cfPakarInput} />
        </label>
      {/if}
    </div>

    <label class="field">Label konklusi <input type="text" required bind:value={conclusionLabel} /></label>
    <label class="field">
      Penjelasan untuk pengguna <span class="hint">ditampilkan di bagian "Mengapa hasilnya seperti ini?"</span>
      <textarea required bind:value={explanation}></textarea>
    </label>

    <div class="stack tight">
      <strong>Premis (CNF)</strong>
      <span class="small muted">Premis dengan nomor kelompok sama digabung <b>ATAU (∨)</b>; antar-kelompok digabung <b>DAN (∧)</b>.</span>
      <div class="table-wrap">
        <table>
          <thead><tr><th style="width:80px">Kelompok</th><th>Fakta</th><th style="width:110px">Operator</th><th style="width:110px">Nilai</th><th></th></tr></thead>
          <tbody>
            {#each premises as p, i (i)}
              <tr>
                <td><input type="number" min="1" max="20" bind:value={p.clauseGroup} /></td>
                <td>
                  <select bind:value={p.factCode} onchange={() => onFactChange(p)}>
                    {#each factGroups as g (g.label)}
                      <optgroup label={g.label}>
                        {#each g.items as f (f.code)}<option value={f.code}>{f.label}</option>{/each}
                      </optgroup>
                    {/each}
                  </select>
                </td>
                <td>
                  <select bind:value={p.operator}>
                    {#each KNOWN_OPERATORS as op (op)}
                      {#if p.factCode === 'F01' || op === 'EQ' || op === 'NEQ'}<option value={op}>{op}</option>{/if}
                    {/each}
                  </select>
                </td>
                <td>
                  {#if p.factCode === 'F01'}
                    <input type="text" inputmode="numeric" bind:value={p.value} />
                  {:else}
                    <select bind:value={p.value}><option value="true">true</option><option value="false">false</option></select>
                  {/if}
                </td>
                <td>
                  <button type="button" class="btn ghost sm" disabled={premises.length === 1} onclick={() => premises.splice(i, 1)} aria-label="Hapus premis">✕</button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <div class="row">
        <button type="button" class="btn secondary sm" onclick={() => addPremise(false)}>+ Premis (ATAU, kelompok sama)</button>
        <button type="button" class="btn secondary sm" onclick={() => addPremise(true)}>+ Premis (DAN, kelompok baru)</button>
      </div>
      <div class="alert info small">Ringkasan: Bila <strong>{preview}</strong>, maka <strong>{conclusionOptions.find((o) => o.value === conclusion)?.label ?? conclusionLabel}</strong></div>
    </div>

    <div class="alert warn small">
      Menyimpan perubahan mengembalikan versi ke status DRAF: uji regresi dan validasi dokter harus diulang sebelum publikasi.
    </div>
    {#if error}<div class="alert danger">{error}</div>{/if}
    <div class="row">
      <button class="btn" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan aturan'}</button>
      <button type="button" class="btn secondary" onclick={onclose}>Batal</button>
    </div>
  </form>
</div>
