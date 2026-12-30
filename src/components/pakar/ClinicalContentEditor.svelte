<script lang="ts">
  import { onMount } from 'svelte';
  import type { KbVersionDetail, KbVersionMeta } from '../../../shared/api';
  import type { EducationGuideDef, RegressionReport } from '../../../shared/types';
  import { api, errorMessage } from '../../lib/api';
  import { formatWibTimestamp } from '../../lib/adminOverview';

  let versions = $state<KbVersionMeta[]>([]);
  let activeDetail = $state<KbVersionDetail | null>(null);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);

  let draftNote = $state('');
  let creatingDraft = $state(false);
  let busyAction = $state<
    'regression' | 'validate' | 'save-disease' | 'save-symptom' | 'save-guide' | 'delete-guide' | null
  >(null);
  let lastRegression = $state<RegressionReport | null>(null);

  let activeTab = $state<'penyakit' | 'gejala' | 'panduan'>('penyakit');
  let selectedDiseaseCode = $state('P01');
  let selectedSymptomCode = $state('G01');

  // Form edit penyakit (edukasi non-obat + field KB v2)
  let diseaseName = $state('');
  let diseaseDesc = $state('');
  let diseaseOverview = $state('');
  let diseaseCauses = $state('');
  let diseaseDo = $state('');
  let diseaseAvoid = $state('');
  let diseaseSeeDoctor = $state('');
  let diseaseEmergency = $state('');

  // Form edit pertanyaan gejala
  let symptomLabel = $state('');
  let symptomQuestion = $state('');
  let symptomExplanation = $state('');

  // Form tambah/edit panduan edukasi praktis (educationGuides -> Tab Edukasi Android)
  let guideCode = $state('EDU01');
  let guideCategory = $state<'PRACTICAL' | 'SAFETY' | 'NUTRITION' | 'DISEASE'>('PRACTICAL');
  let guideBadge = $state('Panduan Praktis');
  let guideTitle = $state('');
  let guideShortDesc = $state('');
  let guideReadMinutes = $state(3);
  let guideSectionHeading = $state('Langkah Praktis Non-Obat');
  let guideSectionSummary = $state('');
  let guideSectionPoints = $state('');
  let guideReferences = $state('');

  const publishedVersion = $derived(versions.find((v) => v.status === 'PUBLISHED') ?? null);
  const openDraft = $derived(versions.find((v) => v.status === 'DRAFT' || v.status === 'VALIDATED') ?? null);
  const isEditable = $derived(activeDetail?.meta.status === 'DRAFT');

  function splitLines(text: string): string[] {
    return text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
  }

  function hydrateDisease(code: string) {
    const d = activeDetail?.diseases.find((item) => item.code === code);
    if (!d) return;
    selectedDiseaseCode = d.code;
    diseaseName = d.name;
    diseaseDesc = d.shortDescription;
    diseaseOverview = d.overview ?? '';
    diseaseCauses = (d.causesAndTriggers ?? []).join('\n');
    diseaseDo = d.educationDo.join('\n');
    diseaseAvoid = d.educationAvoid.join('\n');
    diseaseSeeDoctor = d.educationSeeDoctor.join('\n');
    diseaseEmergency = (d.emergencySigns ?? []).join('\n');
  }

  function hydrateSymptom(code: string) {
    const s = activeDetail?.symptoms.find((item) => item.code === code);
    if (!s) return;
    selectedSymptomCode = s.code;
    symptomLabel = s.label;
    symptomQuestion = s.question;
    symptomExplanation = s.explanation;
  }

  function hydrateGuide(g: EducationGuideDef) {
    guideCode = g.code;
    guideCategory = (['PRACTICAL', 'SAFETY', 'NUTRITION', 'DISEASE'].includes(g.category)
      ? g.category
      : 'PRACTICAL') as typeof guideCategory;
    guideBadge = g.badgeLabel;
    guideTitle = g.title;
    guideShortDesc = g.shortDescription;
    guideReadMinutes = g.readMinutes || 3;
    const sec = g.sections[0];
    guideSectionHeading = sec?.heading ?? 'Langkah Praktis';
    guideSectionSummary = sec?.summary ?? '';
    guideSectionPoints = (sec?.points ?? []).join('\n');
    guideReferences = (g.references ?? []).join('\n');
  }

  function resetNewGuide() {
    const existing = activeDetail?.educationGuides ?? [];
    const nextNum = existing.length + 1;
    guideCode = `EDU${String(nextNum).padStart(2, '0')}`;
    guideCategory = 'PRACTICAL';
    guideBadge = 'Panduan Praktis';
    guideTitle = '';
    guideShortDesc = '';
    guideReadMinutes = 3;
    guideSectionHeading = 'Langkah Praktis Non-Obat';
    guideSectionSummary = '';
    guideSectionPoints = '';
    guideReferences = '';
  }

  async function loadAll() {
    loading = true;
    error = null;
    try {
      const list = await api.get<KbVersionMeta[]>('/api/kb-admin/versions');
      versions = list;
      const target =
        list.find((v) => v.status === 'DRAFT' || v.status === 'VALIDATED') ??
        list.find((v) => v.status === 'PUBLISHED') ??
        list[0];
      if (target) {
        const detail = await api.get<KbVersionDetail>(`/api/kb-admin/versions/${target.versi}`);
        activeDetail = detail;
        hydrateDisease(selectedDiseaseCode || detail.diseases[0]?.code || 'P01');
        hydrateSymptom(selectedSymptomCode || detail.symptoms[0]?.code || 'G01');
        if (detail.educationGuides.length > 0 && !guideTitle) {
          hydrateGuide(detail.educationGuides[0]);
        }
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
      notice = `Draf Basis Pengetahuan v${created.versi} berhasil dibuat. Anda dapat menyunting penyakit, gejala, aturan, dan panduan edukasi.`;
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
      const causes = splitLines(diseaseCauses);
      const emergency = splitLines(diseaseEmergency);
      await api.put(`/api/kb-admin/versions/${activeDetail.meta.versi}/diseases/${orig.code}`, {
        name: diseaseName.trim() || orig.name,
        shortDescription: diseaseDesc.trim() || orig.shortDescription,
        triageRange: orig.triageRange,
        relatedSymptoms: orig.relatedSymptoms,
        educationDo: splitLines(diseaseDo),
        educationAvoid: splitLines(diseaseAvoid),
        educationSeeDoctor: splitLines(diseaseSeeDoctor),
        ...(diseaseOverview.trim() ? { overview: diseaseOverview.trim() } : {}),
        ...(causes.length > 0 ? { causesAndTriggers: causes } : {}),
        ...(emergency.length > 0 ? { emergencySigns: emergency } : {}),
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

  async function handleSaveGuide(e: SubmitEvent) {
    e.preventDefault();
    if (!activeDetail || !isEditable || busyAction) return;
    const code = guideCode.trim().toUpperCase();
    const points = splitLines(guideSectionPoints);
    if (!/^EDU\d{2,3}$/.test(code)) {
      error = 'Kode panduan harus berformat EDU diikuti 2-3 angka (contoh: EDU01).';
      return;
    }
    if (!guideTitle.trim() || !guideShortDesc.trim() || points.length === 0) {
      error = 'Judul, ringkasan, dan minimal 1 poin langkah praktis wajib diisi.';
      return;
    }

    busyAction = 'save-guide';
    error = null;
    notice = null;
    try {
      const refs = splitLines(guideReferences);
      await api.put(`/api/kb-admin/versions/${activeDetail.meta.versi}/education-guides/${code}`, {
        category: guideCategory,
        badgeLabel: guideBadge.trim() || 'Panduan Praktis',
        title: guideTitle.trim(),
        shortDescription: guideShortDesc.trim(),
        readMinutes: Number(guideReadMinutes) || 3,
        sections: [
          {
            heading: guideSectionHeading.trim() || 'Langkah Praktis',
            summary: guideSectionSummary.trim() || null,
            points,
          },
        ],
        ...(refs.length > 0 ? { references: refs } : {}),
      });
      notice = `Panduan edukasi ${code} tersimpan di draf v${activeDetail.meta.versi} dan akan tampil di Tab Edukasi Android setelah dipublikasikan Admin.`;
      await loadAll();
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busyAction = null;
    }
  }

  async function handleDeleteGuide(code: string) {
    if (!activeDetail || !isEditable || busyAction) return;
    busyAction = 'delete-guide';
    error = null;
    notice = null;
    try {
      await api.del(`/api/kb-admin/versions/${activeDetail.meta.versi}/education-guides/${code}`);
      notice = `Panduan ${code} dihapus dari draf v${activeDetail.meta.versi}.`;
      resetNewGuide();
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
        Kelola draf basis pengetahuan yang tersinkron langsung ke aplikasi Android. Perubahan mengikuti alur K9: Draf,
        Uji Regresi, Validasi Empat Mata oleh Pakar berbeda, lalu Publikasi oleh Admin.
      </p>
    </div>

    {#if activeDetail}
      <a class="full-editor-link" href="#/kb/{activeDetail.meta.versi}">Buka Editor Aturan &amp; Diff Lengkap</a>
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
          <button type="button" class="btn-outline" disabled={busyAction !== null} onclick={handleRunRegression}>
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
          <p>
            Draf menyalin basis pengetahuan aktif ({publishedVersion ? `v${publishedVersion.versi}` : 'v1'}) agar aman
            disunting tanpa mengganggu skrining pasien di Android.
          </p>
        </div>
        <div class="draft-create-controls">
          <input
            type="text"
            placeholder="Catatan perubahan (contoh: tambah panduan rehidrasi oralit)"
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
            <button
              type="button"
              role="tab"
              class:active={activeTab === 'panduan'}
              aria-selected={activeTab === 'panduan'}
              onclick={() => (activeTab = 'panduan')}
            >
              Panduan Edukasi ({activeDetail.educationGuides.length})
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
              <select value={selectedDiseaseCode} onchange={(e) => hydrateDisease(e.currentTarget.value)}>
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
              <span>Penjelasan Mendalam / Overview (Opsional KB v2)</span>
              <textarea
                rows="3"
                placeholder="Penjelasan ringkas mekanisme kondisi pencernaan untuk layar Edukasi Android..."
                bind:value={diseaseOverview}
                disabled={!isEditable || busyAction !== null}
              ></textarea>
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
              <span>Penyebab &amp; Pemicu Umum (1 baris per poin, opsional KB v2)</span>
              <textarea rows="3" bind:value={diseaseCauses} disabled={!isEditable || busyAction !== null}></textarea>
            </label>

            <label class="form-field">
              <span>Kapan Harus Segera ke Dokter / IGD (1 baris per poin)</span>
              <textarea rows="3" bind:value={diseaseSeeDoctor} disabled={!isEditable || busyAction !== null}></textarea>
            </label>

            <label class="form-field">
              <span>Tanda Bahaya IGD Khusus Kondisi Ini (1 baris per poin, opsional KB v2)</span>
              <textarea rows="2" bind:value={diseaseEmergency} disabled={!isEditable || busyAction !== null}></textarea>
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
        {:else if activeTab === 'gejala'}
          <form class="edit-form" onsubmit={handleSaveSymptom}>
            <label class="form-field">
              <span>Pilih Gejala</span>
              <select value={selectedSymptomCode} onchange={(e) => hydrateSymptom(e.currentTarget.value)}>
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
        {:else}
          <div class="guides-layout">
            <div class="guides-list">
              <div class="guides-head">
                <strong>Daftar Panduan Praktis Server</strong>
                {#if isEditable}
                  <button type="button" class="btn-outline sm" onclick={resetNewGuide}>+ Panduan Baru</button>
                {/if}
              </div>

              {#if activeDetail.educationGuides.length === 0}
                <p class="empty-guides">
                  Belum ada panduan praktis kustom di KB v{activeDetail.meta.versi}. Aplikasi Android otomatis
                  menampilkan 15 panduan bawaan, dan panduan yang Anda tambahkan di sini akan disinkronkan saat Admin
                  menerbitkan versi ini.
                </p>
              {:else}
                <div class="guide-items">
                  {#each activeDetail.educationGuides as g (g.code)}
                    <div class="guide-row" class:active={guideCode === g.code}>
                      <button type="button" class="guide-select" onclick={() => hydrateGuide(g)}>
                        <span class="guide-code">{g.code}</span>
                        <span class="guide-title">{g.title}</span>
                      </button>
                      {#if isEditable}
                        <button
                          type="button"
                          class="guide-del"
                          disabled={busyAction !== null}
                          onclick={() => handleDeleteGuide(g.code)}
                        >
                          Hapus
                        </button>
                      {/if}
                    </div>
                  {/each}
                </div>
              {/if}
            </div>

            <form class="edit-form" onsubmit={handleSaveGuide}>
              <div class="guide-grid">
                <label class="form-field">
                  <span>Kode Panduan (EDU01, EDU02, ...)</span>
                  <input type="text" bind:value={guideCode} disabled={!isEditable || busyAction !== null} />
                </label>
                <label class="form-field">
                  <span>Kategori Tab Edukasi</span>
                  <select bind:value={guideCategory} disabled={!isEditable || busyAction !== null}>
                    <option value="PRACTICAL">PRACTICAL (Panduan Praktis)</option>
                    <option value="NUTRITION">NUTRITION (Pola Makan &amp; Hidrasi)</option>
                    <option value="SAFETY">SAFETY (Keselamatan &amp; IGD)</option>
                    <option value="DISEASE">DISEASE (Gangguan Pencernaan)</option>
                  </select>
                </label>
                <label class="form-field">
                  <span>Label Badge</span>
                  <input type="text" bind:value={guideBadge} disabled={!isEditable || busyAction !== null} />
                </label>
                <label class="form-field">
                  <span>Estimasi Baca (menit)</span>
                  <input type="number" min="1" max="30" bind:value={guideReadMinutes} disabled={!isEditable || busyAction !== null} />
                </label>
              </div>

              <label class="form-field">
                <span>Judul Panduan Edukasi (Non-Obat)</span>
                <input
                  type="text"
                  placeholder="Contoh: Cara Aman Rehidrasi Oralit Saat Diare"
                  bind:value={guideTitle}
                  disabled={!isEditable || busyAction !== null}
                />
              </label>

              <label class="form-field">
                <span>Ringkasan Singkat</span>
                <textarea rows="2" bind:value={guideShortDesc} disabled={!isEditable || busyAction !== null}></textarea>
              </label>

              <label class="form-field">
                <span>Subjudul Bagian Utama</span>
                <input type="text" bind:value={guideSectionHeading} disabled={!isEditable || busyAction !== null} />
              </label>

              <label class="form-field">
                <span>Pengantar Bagian (Opsional)</span>
                <input type="text" bind:value={guideSectionSummary} disabled={!isEditable || busyAction !== null} />
              </label>

              <label class="form-field">
                <span>Poin Panduan Praktis (1 baris per poin, tanpa rekomendasi obat/dosis)</span>
                <textarea rows="4" bind:value={guideSectionPoints} disabled={!isEditable || busyAction !== null}></textarea>
              </label>

              <label class="form-field">
                <span>Referensi Medis (1 baris per sumber, opsional)</span>
                <textarea rows="2" placeholder="Contoh: WHO Diarrhoeal Disease Guidelines" bind:value={guideReferences} disabled={!isEditable || busyAction !== null}></textarea>
              </label>

              {#if isEditable}
                <div class="form-footer">
                  <span class="meta-time">Tersinkron ke Tab Edukasi Android saat versi ini terbit.</span>
                  <button type="submit" class="btn-primary" disabled={busyAction !== null}>
                    {busyAction === 'save-guide' ? 'Menyimpan...' : 'Simpan Panduan ke Draf'}
                  </button>
                </div>
              {/if}
            </form>
          </div>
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

  .guides-layout {
    display: grid;
    grid-template-columns: 280px 1fr;
    gap: 1.25rem;
    align-items: start;
  }

  .guides-list {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 16px;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .guides-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.85rem;
  }

  .empty-guides {
    margin: 0;
    font-size: 0.81rem;
    line-height: 1.5;
    color: var(--screna-text-secondary);
  }

  .guide-items {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .guide-row {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.45rem 0.55rem;
    border-radius: 12px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
  }

  .guide-row.active {
    border-color: var(--screna-primary);
    background: var(--screna-accent-soft);
  }

  .guide-select {
    flex: 1;
    border: none;
    background: none;
    text-align: left;
    color: var(--screna-text);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 0.12rem;
    padding: 0;
  }

  .guide-code {
    font-family: var(--font-mono);
    font-size: 0.74rem;
    font-weight: 700;
    color: var(--screna-primary);
  }

  .guide-title {
    font-size: 0.82rem;
    font-weight: 600;
    line-height: 1.3;
  }

  .guide-del {
    border: none;
    background: var(--t1-latar);
    color: var(--t1-teks);
    border-radius: 999px;
    padding: 0.25rem 0.55rem;
    font: 600 0.72rem var(--screna-font);
    cursor: pointer;
  }

  .guide-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.8rem;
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

  .btn-outline.sm {
    min-height: 30px;
    padding: 0.3rem 0.7rem;
    font-size: 0.76rem;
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

  @media (max-width: 900px) {
    .guides-layout {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 600px) {
    .guide-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
