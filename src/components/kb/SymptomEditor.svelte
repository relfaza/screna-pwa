<script lang="ts">
  import { untrack } from 'svelte';
  import type { KbVersionDetail, SymptomUpsertRequest } from '../../../shared/api';
  import type { SymptomInfo } from '../../../shared/types';
  import { COMPLAINT_CATEGORIES } from '../../../shared/complaints';
  import Modal from '../Modal.svelte';
  import { api, errorMessage } from '../../lib/api';
  import { PAIN_REGION_LABEL } from '../../lib/kbLabels';

  let {
    versi,
    symptom = null,
    existingCodes,
    onclose,
    onsaved,
  }: {
    versi: number;
    symptom?: SymptomInfo | null;
    existingCodes: string[];
    onclose: () => void;
    onsaved: (d: KbVersionDetail) => void;
  } = $props();

  const initial = untrack(() => $state.snapshot(symptom));
  const nextCode = untrack(() => {
    const max = Math.max(0, ...existingCodes.map((c) => Number(c.slice(1)) || 0));
    return `G${String(max + 1).padStart(2, '0')}`;
  });

  let code = $state(initial?.code ?? nextCode);
  let question = $state(initial?.question ?? '');
  let label = $state(initial?.label ?? '');
  let explanation = $state(initial?.explanation ?? '');
  let isRedFlag = $state(initial?.isRedFlag ?? false);
  let painRegion = $state<string>(initial?.painRegion ?? '');
  let categories = $state<string[]>(initial?.complaintCategories.filter((c) => c !== 'RED_FLAG') ?? []);
  let error = $state<string | null>(null);
  let saving = $state(false);

  async function save(e: SubmitEvent) {
    e.preventDefault();
    saving = true;
    error = null;
    const body: SymptomUpsertRequest = {
      question,
      label,
      explanation,
      isRedFlag,
      painRegion: painRegion || null,
      complaintCategories: isRedFlag ? ['RED_FLAG'] : categories,
    };
    try {
      onsaved(await api.put<KbVersionDetail>(`/api/kb-admin/versions/${versi}/symptoms/${code.trim().toUpperCase()}`, body));
    } catch (err) {
      error = errorMessage(err);
    } finally {
      saving = false;
    }
  }
</script>

<Modal title={initial ? `Ubah gejala ${initial.code}` : 'Gejala baru'} {onclose}>
  <form class="stack" onsubmit={save}>
    {#if !initial}
      <label class="field" style="max-width:12rem">
        Kode <span class="hint">G diikuti angka</span>
        <input type="text" required bind:value={code} />
      </label>
    {/if}
    <label class="field">
      Pertanyaan untuk pasien <span class="hint">dijawab ya/tidak</span>
      <textarea required rows="2" bind:value={question}></textarea>
    </label>
    <label class="field">
      Label singkat <span class="hint">dipakai di hasil dan jejak penalaran</span>
      <input type="text" required bind:value={label} />
    </label>
    <label class="field">
      Penjelasan <span class="hint">muncul saat pasien menekan "Apa maksudnya?"</span>
      <textarea required rows="3" bind:value={explanation}></textarea>
    </label>

    <label class="check">
      <input type="checkbox" bind:checked={isRedFlag} />
      <span>
        <strong>Tanda bahaya</strong> — ditanyakan paling awal untuk semua keluhan. Pastikan ada aturan tanda bahaya yang
        memakai gejala ini, lalu jalankan uji regresi.
      </span>
    </label>

    {#if !isRedFlag}
      <fieldset class="cats">
        <legend>Ditanyakan untuk keluhan</legend>
        {#each COMPLAINT_CATEGORIES as c (c.code)}
          <label class="check"><input type="checkbox" value={c.code} bind:group={categories} /> <span>{c.label}</span></label>
        {/each}
      </fieldset>
    {/if}

    <label class="field" style="max-width:20rem">
      Lokasi nyeri <span class="hint">opsional</span>
      <select bind:value={painRegion}>
        <option value="">Tidak spesifik</option>
        {#each Object.entries(PAIN_REGION_LABEL) as [v, l] (v)}<option value={v}>{l}</option>{/each}
      </select>
    </label>

    <div class="alert warn small">Menyimpan mengembalikan versi ke draf: uji regresi dan validasi pakar lain diulang.</div>
    {#if error}<div class="alert danger" role="alert">{error}</div>{/if}
    <div class="row">
      <button class="btn" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan gejala'}</button>
      <button type="button" class="btn secondary" onclick={onclose}>Batal</button>
    </div>
  </form>
</Modal>

<style>
  .cats {
    border: 1px solid var(--garis);
    border-radius: var(--r-ctrl);
    padding: 0.75rem 1rem;
    margin: 0;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
    gap: 0.25rem 1rem;
  }
  legend {
    font-weight: 700;
    padding: 0 0.35rem;
  }
</style>
