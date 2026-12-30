<script lang="ts">
  import { untrack } from 'svelte';
  import type { DiseaseUpdateRequest, KbVersionDetail } from '../../../shared/api';
  import type { DiseaseInfo, SymptomInfo } from '../../../shared/types';
  import Modal from '../Modal.svelte';
  import ListEditor from './ListEditor.svelte';
  import { api, errorMessage } from '../../lib/api';

  let {
    versi,
    disease,
    symptoms,
    onclose,
    onsaved,
  }: {
    versi: number;
    disease: DiseaseInfo;
    symptoms: SymptomInfo[];
    onclose: () => void;
    onsaved: (d: KbVersionDetail) => void;
  } = $props();

  const initial = untrack(() => $state.snapshot(disease));
  let name = $state(initial.name);
  let shortDescription = $state(initial.shortDescription);
  let triageRange = $state(initial.triageRange);
  let related = $state<string[]>([...initial.relatedSymptoms]);
  let educationDo = $state<string[]>([...initial.educationDo]);
  let educationAvoid = $state<string[]>([...initial.educationAvoid]);
  let educationSeeDoctor = $state<string[]>([...initial.educationSeeDoctor]);
  let error = $state<string | null>(null);
  let saving = $state(false);

  const options = $derived(symptoms.filter((s) => !s.isRedFlag));
  const clean = (xs: string[]) => xs.map((x) => x.trim()).filter(Boolean);

  async function save(e: SubmitEvent) {
    e.preventDefault();
    saving = true;
    error = null;
    const body: DiseaseUpdateRequest = {
      name,
      shortDescription,
      triageRange,
      relatedSymptoms: related,
      educationDo: clean(educationDo),
      educationAvoid: clean(educationAvoid),
      educationSeeDoctor: clean(educationSeeDoctor),
    };
    try {
      onsaved(await api.put<KbVersionDetail>(`/api/kb-admin/versions/${versi}/diseases/${initial.code}`, body));
    } catch (err) {
      error = errorMessage(err);
    } finally {
      saving = false;
    }
  }
</script>

<Modal title="Ubah {initial.name}" {onclose} wide>
  <form class="stack" onsubmit={save}>
    <div class="grid">
      <label class="field">Nama penyakit <input type="text" required bind:value={name} /></label>
      <label class="field">Rentang penanganan <input type="text" required placeholder="Contoh: Perawatan Mandiri sampai Konsultasi Dokter" bind:value={triageRange} /></label>
    </div>
    <label class="field">Deskripsi singkat untuk pasien <textarea required rows="3" bind:value={shortDescription}></textarea></label>

    <fieldset class="rel">
      <legend>Gejala terkait <span class="hint">dipakai untuk persentase kecocokan</span></legend>
      {#each [...options].sort((a, b) => a.label.localeCompare(b.label, 'id')) as s (s.code)}
        <label class="check"><input type="checkbox" value={s.code} bind:group={related} /> <span>{s.label}</span></label>
      {/each}
    </fieldset>

    <ListEditor bind:items={educationDo} label="Yang dapat dilakukan" hint="minimal 1 butir" />
    <ListEditor bind:items={educationAvoid} label="Yang perlu dihindari" />
    <ListEditor bind:items={educationSeeDoctor} label="Segera ke dokter bila" hint="minimal 1 butir" />

    <div class="alert warn small">Menyimpan mengembalikan versi ke draf: uji regresi dan validasi pakar lain diulang.</div>
    {#if error}<div class="alert danger" role="alert">{error}</div>{/if}
    <div class="row">
      <button class="btn" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan penyakit & edukasi'}</button>
      <button type="button" class="btn secondary" onclick={onclose}>Batal</button>
    </div>
  </form>
</Modal>

<style>
  .rel {
    border: 1px solid var(--garis);
    border-radius: var(--r-ctrl);
    padding: 0.75rem 1rem;
    margin: 0;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 0.15rem 1rem;
    max-height: 16rem;
    overflow-y: auto;
  }
  legend {
    font-weight: 700;
    padding: 0 0.35rem;
  }
  legend .hint {
    font-weight: 400;
    color: var(--abu);
    margin-left: 0.35rem;
  }
</style>
