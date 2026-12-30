<script lang="ts">
  import { onMount } from 'svelte';
  import type { KbVersionDetail, KbVersionMeta } from '../../../shared/api';
  import type { RegressionReport } from '../../../shared/types';
  import { api, errorMessage } from '../../lib/api';
  import { formatWibTimestamp } from '../../lib/adminOverview';

  let versions = $state<KbVersionMeta[]>([]);
  let activeDetail = $state<KbVersionDetail | null>(null);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);

  let draftNote = $state('');
  let creatingDraft = $state(false);
  let busyAction = $state<'regression' | 'validate' | 'save-disease' | 'save-symptom' | null>(null);
  let lastRegression = $state<RegressionReport | null>(null);

  let activeTab = $state<'penyakit' | 'gejala'>('penyakit');
  let selectedDiseaseCode = $state('P01');
  let selectedSymptomCode = $state('G01');

  // Form edit penyakit (edukasi non-obat)
  let diseaseName = $state('');
  let diseaseDesc = $state('');
  let diseaseDo = $state('');
  let diseaseAvoid = $state('');
  let diseaseSeeDoctor = $state('');

  // Form edit pertanyaan gejala
  let symptomLabel = $state('');
  let symptomQuestion = $state('');
  let symptomExplanation = $state('');

  const publishedVersion = $derived(versions.find((v) => v.status === 'PUBLISHED') ?? null);
  const openDraft = $derived(versions.find((v) => v.status === 'DRAFT' || v.status === 'VALIDATED') ?? null);
  const isEditable = $derived(activeDetail?.meta.status === 'DRAFT');

  function hydrateDisease(code: string) {
    const d = activeDetail?.diseases.find((item) => item.code === code);
    if (!d) return;
    selectedDiseaseCode = d.code;
    diseaseName = d.name;
    diseaseDesc = d.shortDescription;
    diseaseDo = d.educationDo.join('\n');
    diseaseAvoid = d.educationAvoid.join('\n');
    diseaseSeeDoctor = d.educationSeeDoctor.join('\n');
  }

  function hydrateSymptom(code: string) {
    const s = activeDetail?.symptoms.find((item) => item.code === code);
    if (!s) return;
    selectedSymptomCode = s.code;
    symptomLabel = s.label;
    symptomQuestion = s.question;
    symptomExplanation = s.explanation;
  }

  async function loadAll() {
    loading = true;
    error = null;
    try {
      const list = await api.get<KbVersionMeta[]>('/api/kb-admin/versions');
      versions = list;
      const target = list.find((v) => v.status === 'DRAFT' || v.status === 'VALIDATED') ?? list.find((v) => v.status === 'PUBLISHED') ?? list[0];
      if (target) {
        const detail = await api.get<KbVersionDetail>(`/api/kb-admin/versions/${target.versi}`);
        activeDetail = detail;
        hydrateDisease(selectedDiseaseCode || detail.diseases[0]?.code || 'P01');
        hydrateSymptom(selectedSymptomCode || detail.symptoms[0]?.code || 'G01');
      }
    } catch (err) {
      error = errorMessage(err);
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void loadAll();
  });

  async function handleCreateDraft(e: SubmitEvent) {
    e.preventDefault();
    if (creatingDraft) return;
    creatingDraft = true;
    error = null;
    notice = null;
    try {
      const created = await api.post<KbVersionMeta>('/api/kb-admin/versions', {
        catatan: draftNote.trim() || undefined,
      });
      draftNote = '';
      notice = `Draf Basis Pengetahuan v${created.versi} berhasil dibuat. Anda sekarang dapat menyunting pertanyaan gejala dan edukasi klinis.`;
      await loadAll();
    } catch (err) {
      error = errorMessage(err);
    } finally {
      creatingDraft = false;
    }
  }

  async function handleSaveDisease(e: SubmitEvent) {
    e.preventDefault();
    if (!activeDetail || !isEditable || busyAction) return;
    const orig = activeDetail.diseases.find((d) => d.code === selectedDiseaseCode);
    if (!orig) return;

    busyAction = 'save-disease';
    error = null;
    notice = null;
    try {
      const splitLines = (text: string) =>
        text
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);

      await api.put(`/api/kb-admin/versions/${activeDetail.meta.versi}/diseases/${orig.code}`, {
        name: diseaseName.trim() || orig.name,
        shortDescription: diseaseDesc.trim() || orig.shortDescription,
        triageRange: orig.triageRange,
        relatedSymptoms: orig.relatedSymptoms,
        educationDo: splitLines(diseaseDo),
        educationAvoid: splitLines(diseaseAvoid),
        educationSeeDoctor: splitLines(diseaseSeeDoctor),
      });
      notice = `Edukasi klinis ${orig.code} pada KB v${activeDetail.meta.versi} berhasil disimpan.`;
      await loadAll();
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busyAction = null;
    }
  }

  async function handleSaveSymptom(e: SubmitEvent) {
    e.preventDefault();
    if (!activeDetail || !isEditable || busyAction) return;
    const orig = activeDetail.symptoms.find((s) => s.code === selectedSymptomCode);
    if (!orig) return;

    busyAction = 'save-symptom';
    error = null;
    notice = null;
    try {
      await api.put(`/api/kb-admin/versions/${activeDetail.meta.versi}/symptoms/${orig.code}`, {
        question: symptomQuestion.trim() || orig.question,
        label: symptomLabel.trim() || orig.label,
        explanation: symptomExplanation.trim() || orig.explanation,
        isRedFlag: orig.isRedFlag,
        painRegion: orig.painRegion,
        complaintCategories: orig.complaintCategories,
      });
      notice = `Pertanyaan gejala ${orig.code} pada KB v${activeDetail.meta.versi} berhasil disimpan.`;
      await loadAll();
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busyAction = null;
    }
  }

  async function handleRunRegression() {
    if (!activeDetail || busyAction) return;
    busyAction = 'regression';
    error = null;
    notice = null;
    try {
      const report = await api.post<RegressionReport>(`/api/kb-admin/versions/${activeDetail.meta.versi}/regression`);
      lastRegression = report;
      await loadAll();
      if (report.passed) {
        notice = `Uji regresi KB v${activeDetail.meta.versi} LULUS (Red Flag ${report.redFlagSensitivity}%, Triase ${report.triageAccuracy}%). Siap divalidasi empat mata oleh Pakar lain.`;
      } else {
        error = `Uji regresi KB v${activeDetail.meta.versi} GAGAL. Perbaiki aturan atau gejala sebelum validasi.`;
      }
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busyAction = null;
    }
  }

  async function handleValidateFourEyes() {
    if (!activeDetail || busyAction) return;
    busyAction = 'validate';
    error = null;
    notice = null;
    try {
      await api.post(`/api/kb-admin/versions/${activeDetail.meta.versi}/validate`);
      notice = `KB v${activeDetail.meta.versi} berhasil divalidasi empat mata. Admin sekarang dapat menerbitkannya ke aplikasi Android.`;
      await loadAll();
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busyAction = null;
    }
  }
</script>

<section class="editor-section" aria-labelledby="editor-heading">
  <div class="section-top">
    <div class="section-copy">
      <div class="title-row">
        <h2 id="editor-heading">Basis Pengetahuan Klinis (Live Versi KB)</h2>
        {#if activeDetail}
          <span class="version-pill">v{activeDetail.meta.versi} &bull; {activeDetail.meta.status}</span>
        {/if}
      </div>
      <p>
        Kelola draf basis pengetahuan yang terhubung langsung ke mesin skrining Android. Perubahan mengikuti alur K9:
        Draf, Uji Regresi, Validasi Empat Mata oleh Pakar berbeda, lalu Publikasi oleh Admin.
      </p>
    </div>

    {#if activeDetail}
      <a class="full-editor-link" href="#/kb/{activeDetail.meta.versi}">Buka Editor Aturan Lengkap</a>
    {/if}
  </div>

  {#if notice}
    <div class="toast success" role="status" aria-live="polite">
      <span>{notice}</span>
      <button type="button" class="toast-close" aria-label="Tutup" onclick={() => (notice = null)}>&times;</button>
    </div>
  {/if}

  {#if error}
    <div class="toast danger" role="alert">
      <span>{error}</span>
      <button type="button" class="toast-close" aria-label="Tutup" onclick={() => (error = null)}>&times;</button>
    </div>
  {/if}

  {#if loading && !activeDetail}
    <div class="spinner" role="status" aria-label="Memuat versi KB"></div>
  {:else}
    <div class="workflow-bar">
      <div class="wf-meta">
        <span class="wf-item">
          Aktif di Android: <strong>{publishedVersion ? `v${publishedVersion.versi}` : '-'}</strong>
        </span>
        {#if openDraft}
          <span class="wf-item">
            Draf terbuka: <strong>v{openDraft.versi} ({openDraft.status})</strong>
          </span>
          <span class="wf-item">
            Regresi:
            <strong>
              {openDraft.sensitivitasRedFlag === null
                ? 'Belum diuji'
                : `${openDraft.ujiRegresiLulus ? 'Lulus' : 'Gagal'} (${openDraft.sensitivitasRedFlag}% RF, ${openDraft.akurasiTriase}% Triase)`}
            </strong>
          </span>
        {:else}
          <span class="wf-item">Tidak ada draf terbuka. Buat draf baru untuk mengubah konten klinis.</span>
        {/if}
      </div>

      <div class="wf-actions">
        {#if openDraft}
          <button
            type="button"
            class="btn-outline"
            disabled={busyAction !== null}
            onclick={handleRunRegression}
          >
            {busyAction === 'regression' ? 'Menguji...' : 'Jalankan Uji Regresi'}
          </button>
          {#if openDraft.status === 'DRAFT'}
            <button
              type="button"
              class="btn-primary"
              disabled={busyAction !== null || !openDraft.ujiRegresiLulus}
              title={openDraft.ujiRegresiLulus
                ? 'Validasi empat mata oleh Pakar yang berbeda dari penyunting draf'
                : 'Jalankan dan luluskan uji regresi terlebih dahulu'}
              onclick={handleValidateFourEyes}
            >
              {busyAction === 'validate' ? 'Memvalidasi...' : 'Validasi Empat Mata'}
            </button>
          {/if}
        {/if}
      </div>
    </div>

    {#if !openDraft}
      <form class="draft-create-card" onsubmit={handleCreateDraft}>
        <div class="draft-create-copy">
          <h3>Buat Draf Versi Baru</h3>
          <p>Draf akan menyalin basis pengetahuan aktif ({publishedVersion ? `v${publishedVersion.versi}` : 'v1'}) agar aman disunting tanpa mengganggu pasien Android.</p>
        </div>
        <div class="draft-create-controls">
          <input
            type="text"
            placeholder="Catatan perubahan (contoh: perjelas edukasi GERD)"
            bind:value={draftNote}
            disabled={creatingDraft}
          />
          <button type="submit" class="btn-primary" disabled={creatingDraft}>
            {creatingDraft ? 'Membuat...' : 'Buat Draf Baru'}
          </button>
        </div>
      </form>
    {/if}

    {#if lastRegression}
      <div class="reg-banner" class:ok={lastRegression.passed} class:bad={!lastRegression.passed}>
        <strong>Uji Regresi {lastRegression.passed ? 'LULUS' : 'GAGAL'}</strong>
        <span>
          Sensitivitas red flag {lastRegression.redFlagSensitivity}% &bull; Akurasi triase {lastRegression.triageAccuracy}%
        </span>
      </div>
    {/if}

    {#if activeDetail}
      <div class="editor-card">
        <div class="editor-tabs-row">
          <div class="tabs" role="tablist">
            <button
              type="button"
              role="tab"
              class:active={activeTab === 'penyakit'}
              aria-selected={activeTab === 'penyakit'}
              onclick={() => (activeTab = 'penyakit')}
            >
              Edukasi 5 Penyakit
            </button>
            <button
              type="button"
              role="tab"
              class:active={activeTab === 'gejala'}
              aria-selected={activeTab === 'gejala'}
              onclick={() => (activeTab = 'gejala')}
            >
              Pertanyaan Gejala ({activeDetail.symptoms.length})
            </button>
          </div>

          <span class="readonly-hint">
            {#if isEditable}
              Mode Sunting Draf v{activeDetail.meta.versi}
            {:else}
              Hanya Baca (v{activeDetail.meta.versi} berstatus {activeDetail.meta.status})
            {/if}
          </span>
        </div>

        {#if activeTab === 'penyakit'}
          <form class="edit-form" onsubmit={handleSaveDisease}>
            <label class="form-field">
              <span>Pilih Kondisi Pencernaan</span>
              <select
                value={selectedDiseaseCode}
                onchange={(e) => hydrateDisease(e.currentTarget.value)}
              >
                {#each activeDetail.diseases as d (d.code)}
                  <option value={d.code}>{d.code} - {d.name}</option>
                {/each}
              </select>
            </label>

            <label class="form-field">
              <span>Nama Kondisi</span>
              <input type="text" bind:value={diseaseName} disabled={!isEditable || busyAction !== null} />
            </label>

            <label class="form-field">
              <span>Deskripsi Singkat (Bahasa Awam)</span>
              <textarea rows="2" bind:value={diseaseDesc} disabled={!isEditable || busyAction !== null}></textarea>
            </label>

            <label class="form-field">
              <span>Edukasi Yang Boleh Dilakukan (1 baris per poin, non-obat)</span>
              <textarea rows="4" bind:value={diseaseDo} disabled={!isEditable || busyAction !== null}></textarea>
            </label>

            <label class="form-field">
              <span>Hal Yang Sebaiknya Dihindari (1 baris per poin)</span>
              <textarea rows="3" bind:value={diseaseAvoid} disabled={!isEditable || busyAction !== null}></textarea>
            </label>

            <label class="form-field">
              <span>Kapan Harus Segera ke Dokter / IGD (1 baris per poin)</span>
              <textarea rows="3" bind:value={diseaseSeeDoctor} disabled={!isEditable || busyAction !== null}></textarea>
            </label>

            {#if isEditable}
              <div class="form-footer">
                <span class="meta-time">Terakhir diperbarui: {formatWibTimestamp(activeDetail.meta.updatedAt)}</span>
                <button type="submit" class="btn-primary" disabled={busyAction !== null}>
                  {busyAction === 'save-disease' ? 'Menyimpan...' : 'Simpan Edukasi ke Draf'}
                </button>
              </div>
            {/if}
          </form>
        {:else}
          <form class="edit-form" onsubmit={handleSaveSymptom}>
            <label class="form-field">
              <span>Pilih Gejala</span>
              <select
                value={selectedSymptomCode}
                onchange={(e) => hydrateSymptom(e.currentTarget.value)}
              >
                {#each activeDetail.symptoms as s (s.code)}
                  <option value={s.code}>
                    {s.code} - {s.label} {s.isRedFlag ? '[Tanda Bahaya]' : ''}
                  </option>
                {/each}
              </select>
            </label>

            <label class="form-field">
              <span>Label Ringkas Gejala</span>
              <input type="text" bind:value={symptomLabel} disabled={!isEditable || busyAction !== null} />
            </label>

            <label class="form-field">
              <span>Kalimat Pertanyaan di Aplikasi Android</span>
              <textarea rows="2" bind:value={symptomQuestion} disabled={!isEditable || busyAction !== null}></textarea>
            </label>

            <label class="form-field">
              <span>Penjelasan Bantuan untuk Pasien Awam</span>
              <textarea rows="3" bind:value={symptomExplanation} disabled={!isEditable || busyAction !== null}></textarea>
            </label>

            {#if isEditable}
              <div class="form-footer">
                <span class="meta-time">Terakhir diperbarui: {formatWibTimestamp(activeDetail.meta.updatedAt)}</span>
                <button type="submit" class="btn-primary" disabled={busyAction !== null}>
                  {busyAction === 'save-symptom' ? 'Menyimpan...' : 'Simpan Gejala ke Draf'}
                </button>
              </div>
            {/if}
          </form>
        {/if}
      </div>
    {/if}
  {/if}
</section>

<style>
  .editor-section {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
  }

  .section-top {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .title-row {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
    margin-bottom: 0.2rem;
  }

  .section-copy h2 {
    margin: 0;
    font-size: 1.2rem;
    font-weight: 800;
    letter-spacing: -0.025em;
  }

  .section-copy p {
    margin: 0;
    font-size: 0.86rem;
    color: var(--screna-text-secondary);
    max-width: 72ch;
  }

  .version-pill {
    padding: 0.2rem 0.65rem;
    border-radius: 999px;
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    font-size: 0.75rem;
    font-weight: 700;
  }

  .full-editor-link {
    display: inline-flex;
    align-items: center;
    padding: 0.5rem 1rem;
    border-radius: 999px;
    border: 1px solid var(--screna-accent-border);
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    font-size: 0.84rem;
    font-weight: 700;
    text-decoration: none;
  }

  .toast {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.82rem 1.05rem;
    border-radius: 14px;
    font-size: 0.86rem;
    font-weight: 600;
  }

  .toast.success {
    background: var(--t3-latar);
    border: 1px solid var(--t3-garis);
    color: var(--t3-teks);
  }

  .toast.danger {
    background: var(--t1-latar);
    border: 1px solid var(--t1-garis);
    color: var(--t1-teks);
  }

  .toast-close {
    border: none;
    background: none;
    color: inherit;
    font-size: 1.25rem;
    cursor: pointer;
  }

  .workflow-bar {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 18px;
    padding: 1rem 1.25rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.85rem 1.25rem;
    flex-wrap: wrap;
    box-shadow: var(--screna-shadow-sm);
  }

  .wf-meta {
    display: flex;
    gap: 0.4rem 1.2rem;
    flex-wrap: wrap;
    font-size: 0.84rem;
    color: var(--screna-text-secondary);
  }

  .wf-meta strong {
    color: var(--screna-text);
  }

  .wf-actions {
    display: flex;
    gap: 0.55rem;
    flex-wrap: wrap;
  }

  .draft-create-card {
    background: var(--screna-surface);
    border: 1px solid var(--screna-accent-border);
    border-radius: 20px;
    padding: 1.25rem 1.35rem;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .draft-create-copy h3 {
    margin: 0 0 0.2rem;
    font-size: 1rem;
  }

  .draft-create-copy p {
    margin: 0;
    font-size: 0.84rem;
    color: var(--screna-text-secondary);
  }

  .draft-create-controls {
    display: flex;
    gap: 0.65rem;
    flex-wrap: wrap;
  }

  .draft-create-controls input {
    flex: 1;
    min-width: 240px;
  }

  .reg-banner {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    padding: 0.82rem 1.1rem;
    border-radius: 14px;
    font-size: 0.85rem;
  }

  .reg-banner.ok {
    background: var(--t3-latar);
    border: 1px solid var(--t3-garis);
    color: var(--t3-teks);
  }

  .reg-banner.bad {
    background: var(--t1-latar);
    border: 1px solid var(--t1-garis);
    color: var(--t1-teks);
  }

  .editor-card {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 20px;
    padding: 1.35rem;
    display: flex;
    flex-direction: column;
    gap: 1rem;
    box-shadow: var(--screna-shadow-sm);
  }

  .editor-tabs-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .editor-tabs-row .tabs {
    margin-bottom: 0;
  }

  .readonly-hint {
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--screna-text-secondary);
    padding: 0.25rem 0.7rem;
    border-radius: 999px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
  }

  .edit-form {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .form-field {
    display: flex;
    flex-direction: column;
    gap: 0.32rem;
    font-size: 0.84rem;
    font-weight: 600;
    color: var(--screna-text);
  }

  .form-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    padding-top: 0.5rem;
    border-top: 1px solid var(--garis-lembut);
  }

  .meta-time {
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
  }

  .btn-outline {
    min-height: 40px;
    padding: 0.48rem 1rem;
    border-radius: 999px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
    font: 600 0.84rem/1 var(--screna-font);
    cursor: pointer;
  }

  .btn-primary {
    min-height: 40px;
    padding: 0.5rem 1.15rem;
    border-radius: 999px;
    border: none;
    background: var(--screna-primary-gradient);
    color: #ffffff;
    font: 700 0.84rem/1 var(--screna-font);
    cursor: pointer;
  }

  .btn-primary:disabled,
  .btn-outline:disabled {
    opacity: 0.48;
    cursor: not-allowed;
  }
</style>
