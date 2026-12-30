<script lang="ts">
  import type { ShareOptions } from '../../../shared/api';
  import {
    cleanTechnicalCodes,
    complaintHumanLabel,
    painLocationHumanLabel,
    triggerHumanLabel,
  } from '../../../shared/clinicalLabels';
  import { errorMessage } from '../../lib/api';
  import { formatAuditWibTime } from '../../lib/adminAuditLog';
  import {
    fetchPakarSummaryDetail,
    formatPakarDate,
    savePakarFollowUpNote,
    type PakarSummaryDetail,
  } from '../../lib/pakarSummaries';

  interface Props {
    selectedId: number | null;
    onNoteSaved?: (detail: PakarSummaryDetail) => void;
    onBackToList?: () => void;
    showBackButton?: boolean;
  }

  let { selectedId, onNoteSaved, onBackToList, showBackButton = false }: Props = $props();

  let detail = $state<PakarSummaryDetail | null>(null);
  let loading = $state(false);
  let loadError = $state<string | null>(null);

  let explainOpen = $state(true);
  let deniedOpen = $state(false);
  let noteText = $state('');
  let noteError = $state<string | null>(null);
  let saveBusy = $state(false);
  let saveNotice = $state<string | null>(null);

  const NOTE_TEMPLATES: Array<{ label: string; text: string }> = [
    {
      label: 'Evaluasi IGD',
      text: 'Berdasarkan tanda bahaya yang dilaporkan, mohon segera menuju IGD rumah sakit terdekat atau hubungi 119 untuk pemeriksaan langsung oleh dokter. Hindari menunda pemeriksaan dan jangan berkendara sendiri.',
    },
    {
      label: 'Pemeriksaan Dokter',
      text: 'Disarankan melakukan pemeriksaan fisik langsung ke dokter umum atau dokter penyakit dalam untuk memastikan penyebab keluhan pencernaan dan rencana penanganan yang tepat.',
    },
    {
      label: 'Hidrasi & Pola Makan',
      text: 'Lakukan pemantauan mandiri dengan menjaga asupan cairan bertahap, mengonsumsi makanan lunak atau mudah dicerna dalam porsi kecil, dan mencatat perubahan gejala setiap hari.',
    },
    {
      label: 'Tanda Bahaya Kembali',
      text: 'Segera cari pertolongan medis darurat bila muncul muntah atau BAB berdarah, demam tinggi menetap, nyeri perut kanan bawah yang memberat, sesak napas, atau tanda dehidrasi berat.',
    },
  ];

  const redFlagPositives = $derived(
    (detail?.jawabanGejala ?? []).filter(
      (s) => s.isRedFlag && (s.isPositif ?? !s.jawaban.toLowerCase().startsWith('tidak'))
    )
  );
  const regularPositives = $derived(
    (detail?.jawabanGejala ?? []).filter(
      (s) => !s.isRedFlag && (s.isPositif ?? !s.jawaban.toLowerCase().startsWith('tidak'))
    )
  );
  const deniedSymptoms = $derived(
    (detail?.jawabanGejala ?? []).filter(
      (s) => !(s.isPositif ?? !s.jawaban.toLowerCase().startsWith('tidak'))
    )
  );

  function applyTemplate(text: string) {
    noteError = null;
    if (!noteText.trim()) noteText = text;
    else noteText = `${noteText.trim()}\n\n${text}`;
  }

  function handlePrint() {
    window.print();
  }

  let lastLoadedId = -1;
  let requestSeq = 0;

  async function loadDetail(id: number) {
    const seq = ++requestSeq;
    loading = true;
    loadError = null;
    noteError = null;
    saveNotice = null;
    try {
      const res = await fetchPakarSummaryDetail(id);
      if (seq !== requestSeq) return;
      detail = res;
      noteText = res.catatanDokter ?? '';
      explainOpen = true;
      deniedOpen = false;
    } catch (err) {
      if (seq !== requestSeq) return;
      detail = null;
      loadError = errorMessage(err);
    } finally {
      if (seq === requestSeq) loading = false;
    }
  }

  $effect(() => {
    if (selectedId === null) {
      lastLoadedId = -1;
      detail = null;
      loadError = null;
      noteText = '';
      saveNotice = null;
      return;
    }
    if (selectedId !== lastLoadedId) {
      lastLoadedId = selectedId;
      void loadDetail(selectedId);
    }
  });

  function answerTone(ans: string, isRedFlag?: boolean): 'red' | 'yes' | 'maybe' | 'no' {
    const lower = ans.toLowerCase();
    if (lower.startsWith('tidak')) return 'no';
    if (isRedFlag) return 'red';
    if (lower.includes('kadang')) return 'maybe';
    return 'yes';
  }

  function opsiDataLabel(opsi?: ShareOptions): string {
    if (!opsi) return 'Ringkasan Standar';
    const parts: string[] = [];
    if (opsi.jawaban) parts.push('Jawaban Gejala');
    if (opsi.jejakAturan) parts.push('Jejak Aturan');
    if (opsi.konteks) parts.push('Konteks Klinis');
    return parts.length > 0 ? parts.join(', ') : 'Ringkasan Saja (Minimalisasi UU PDP)';
  }

  async function handleSaveNote(e: SubmitEvent) {
    e.preventDefault();
    if (!detail || saveBusy) return;
    noteError = null;
    saveNotice = null;

    const trimmed = noteText.trim();
    if (!trimmed) {
      noteError = 'Catatan tindak lanjut wajib diisi sebelum disimpan.';
      return;
    }

    saveBusy = true;
    try {
      const res = await savePakarFollowUpNote(detail.id, trimmed);
      detail = res.detail;
      noteText = res.detail.catatanDokter ?? trimmed;
      saveNotice = res.message;
      onNoteSaved?.(res.detail);
    } catch (err) {
      noteError = errorMessage(err);
    } finally {
      saveBusy = false;
    }
  }
</script>

<section class="detail-section" aria-labelledby="detail-section-title">
  {#if selectedId === null}
    <div class="empty-card">
      <h2 id="detail-section-title">Detail Skrining Terpilih</h2>
      <p>
        Pilih salah satu baris aktif pada tabel <strong>Ringkasan Masuk</strong> atau masukkan kode berbagi
        <code>SCR-...</code> untuk meninjau jawaban gejala, jejak aturan, dan menulis catatan tindak lanjut.
      </p>
      {#if showBackButton && onBackToList}
        <button type="button" class="back-btn" onclick={onBackToList}>Kembali ke Ringkasan Masuk</button>
      {/if}
    </div>
  {:else if loading && !detail}
    <div class="spinner" role="status" aria-label="Memuat detail skrining"></div>
  {:else if loadError}
    <div class="error-card" role="alert">
      <div>
        <h2 id="detail-section-title">Detail Skrining Tidak Dapat Dibuka</h2>
        <p>{loadError}</p>
      </div>
      <div class="error-actions">
        {#if showBackButton && onBackToList}
          <button type="button" class="back-btn" onclick={onBackToList}>Kembali</button>
        {/if}
        <button type="button" class="retry-btn" onclick={() => loadDetail(selectedId)}>Coba lagi</button>
      </div>
    </div>
  {:else if detail}
    <div class="detail-shell">
      <header class="detail-header">
        <div class="header-left">
          {#if showBackButton && onBackToList}
            <button type="button" class="back-chip" onclick={onBackToList}>&larr; Ringkasan Masuk</button>
          {/if}
          <div>
            <h2 id="detail-section-title">
              {detail.pasienNama}
              {#if detail.usiaTahun !== null}
                <span>({detail.usiaTahun} tahun)</span>
              {/if}
              &bull; {formatPakarDate(detail.tanggal)}
            </h2>
            <p class="header-meta">
              Privasi berbagi: <strong>{opsiDataLabel(detail.opsiData)}</strong>
              {#if detail.jumlahDibuka !== undefined}
                &bull; Dibuka {detail.jumlahDibuka}x
              {/if}
            </p>
          </div>
        </div>

        <div class="header-right no-print">
          <button type="button" class="print-btn" onclick={handlePrint}>Cetak Ringkasan</button>
          <span class="code-pill">{detail.kode}</span>
          <span class="access-pill">Sisa akses: {detail.sisaHariAkses} hari</span>
        </div>
      </header>

      <div class="detail-grid">
        <div class="col-stack">
          <article class="panel">
            <div class="panel-head">
              <h3>Ringkasan Jawaban Gejala</h3>
              <span class="sub-chip">{detail.jawabanGejala.length} pertanyaan tercatat</span>
            </div>

            {#if detail.jawabanGejala.length === 0}
              <p class="muted-note">Pasien memilih mode berbagi ringkasan saja (daftar jawaban gejala tidak disertakan).</p>
            {:else}
              {#if redFlagPositives.length > 0}
                <div class="sym-group danger-group">
                  <span class="sg-title danger">Tanda Bahaya Terdeteksi ({redFlagPositives.length})</span>
                  <ul class="symptom-list">
                    {#each redFlagPositives as sym (sym.kode)}
                      <li>
                        <span class="sym-label">{sym.label}</span>
                        <span class="sym-answer red">{sym.jawaban}</span>
                      </li>
                    {/each}
                  </ul>
                </div>
              {/if}

              <div class="sym-group">
                <span class="sg-title">Keluhan &amp; Gejala yang Dialami ({regularPositives.length})</span>
                {#if regularPositives.length === 0}
                  <p class="muted-note">Tidak ada gejala pendukung positif lainnya yang tercatat.</p>
                {:else}
                  <ul class="symptom-list">
                    {#each regularPositives as sym (sym.kode)}
                      {@const tone = answerTone(sym.jawaban, false)}
                      <li>
                        <span class="sym-label">{sym.label}</span>
                        <span class={`sym-answer ${tone}`}>{sym.jawaban}</span>
                      </li>
                    {/each}
                  </ul>
                {/if}
              </div>

              {#if deniedSymptoms.length > 0}
                <div class="denied-wrap">
                  <button
                    type="button"
                    class="denied-toggle"
                    aria-expanded={deniedOpen}
                    onclick={() => (deniedOpen = !deniedOpen)}
                  >
                    <span>Gejala yang Disangkal / Tidak Dialami ({deniedSymptoms.length})</span>
                    <span class="acc-chevron small" class:open={deniedOpen} aria-hidden="true"></span>
                  </button>
                  {#if deniedOpen}
                    <ul class="symptom-list denied-list">
                      {#each deniedSymptoms as sym (sym.kode)}
                        <li>
                          <span class="sym-label">{sym.label}</span>
                          <span class="sym-answer no">{sym.jawaban}</span>
                        </li>
                      {/each}
                    </ul>
                  {/if}
                </div>
              {/if}
            {/if}
          </article>

          <article class="panel">
            <div class="panel-head">
              <h3>Fakta Kontekstual &amp; Profil Klinis</h3>
            </div>

            {#if detail.faktaKontekstual}
              <div class="facts-grid">
                <div class="fact-card">
                  <span class="fact-label">Durasi</span>
                  <strong class="fact-value">{detail.faktaKontekstual.durasiLabel}</strong>
                </div>

                <div class="fact-card">
                  <span class="fact-label">Kelompok Rentan</span>
                  <strong class="fact-value">{detail.faktaKontekstual.kelompokRentan}</strong>
                </div>

                <div
                  class="fact-card"
                  class:safe={!detail.faktaKontekstual.adaTandaWaspada}
                  class:warn={detail.faktaKontekstual.adaTandaWaspada}
                >
                  <span class="fact-label">Tanda Bahaya</span>
                  <strong class="fact-value">{detail.faktaKontekstual.tandaWaspada}</strong>
                </div>
              </div>
            {:else}
              <p class="muted-note">Fakta kontekstual rinci tidak disertakan sesuai pilihan privasi pasien.</p>
            {/if}

            {#if detail.lokasiNyeri || detail.jamMakanTerakhir || detail.riwayatAlergi || detail.metadataKlinis}
              <div class="extra-clinical">
                {#if detail.metadataKlinis?.subjectType}
                  <div class="clinical-item">
                    <span>Subjek Skrining</span>
                    <strong>
                      {detail.metadataKlinis.subjectLabel ||
                        (detail.metadataKlinis.subjectType === 'FAMILY' ? 'Keluarga / Anak' : 'Diri sendiri')}
                      {#if detail.metadataKlinis.subjectAge !== null && detail.metadataKlinis.subjectAge !== undefined}
                        ({detail.metadataKlinis.subjectAge} thn{detail.metadataKlinis.subjectGender ? `, ${detail.metadataKlinis.subjectGender}` : ''})
                      {/if}
                    </strong>
                  </div>
                {/if}
                {#if detail.lokasiNyeri}
                  <div class="clinical-item">
                    <span>Lokasi Nyeri</span>
                    <strong>{painLocationHumanLabel(detail.lokasiNyeri)}</strong>
                  </div>
                {/if}
                <div class="clinical-item">
                  <span>Keluhan Utama</span>
                  <strong>{complaintHumanLabel(detail.keluhanUtama)}</strong>
                </div>
                {#if detail.jamMakanTerakhir}
                  <div class="clinical-item">
                    <span>Jam Makan Terakhir</span>
                    <strong>{detail.jamMakanTerakhir}</strong>
                  </div>
                {/if}
                {#if detail.riwayatAlergi}
                  <div class="clinical-item">
                    <span>Riwayat Alergi</span>
                    <strong>{detail.riwayatAlergi}</strong>
                  </div>
                {/if}
              </div>
            {/if}

            {#if detail.metadataKlinis?.triggers && detail.metadataKlinis.triggers.length > 0}
              <div class="triggers-wrap">
                <span class="fact-label">Faktor Pemicu yang Dilaporkan</span>
                <div class="trigger-chips">
                  {#each detail.metadataKlinis.triggers as trig (trig)}
                    <span class="trigger-chip">{triggerHumanLabel(trig)}</span>
                  {/each}
                </div>
              </div>
            {/if}
          </article>
        </div>

        <div class="col-stack">
          <article class={`triage-card ${detail.kodeTriase.toLowerCase()}`}>
            <div class="triage-copy">
              <span class="triage-kicker">Rekomendasi Penanganan</span>
              <h3>{detail.labelTriase}</h3>
              <p class="suspected-line">
                Dugaan utama: <strong>{cleanTechnicalCodes(detail.dugaanUtama)}</strong>
                {#if detail.cfDugaanAkhir !== null}
                  <span class="cf-pill">Tingkat keyakinan {Math.round(detail.cfDugaanAkhir * 100)}%</span>
                {/if}
              </p>
              {#if detail.metadataKlinis?.skippedAfterRedFlag}
                <p class="skip-note">Pasien memilih melewati sisa pertanyaan setelah tanda bahaya terdeteksi.</p>
              {/if}
              {#if detail.metadataKlinis?.suspectedCf && detail.metadataKlinis.suspectedCf.length > 0}
                <div class="cf-list">
                  {#each detail.metadataKlinis.suspectedCf as item (item.code)}
                    {@const pct = Math.round(item.cf * 100)}
                    <div class="cf-row">
                      <span>{item.name}</span>
                      <div class="cf-track"><div class="cf-fill" style={`width: ${pct}%`}></div></div>
                      <strong>{pct}%</strong>
                    </div>
                  {/each}
                </div>
              {/if}
            </div>
          </article>

          <article class="panel accordion-panel">
            <button
              type="button"
              class="accordion-trigger"
              aria-expanded={explainOpen}
              onclick={() => (explainOpen = !explainOpen)}
            >
              <span class="acc-title">Alasan Penentuan Hasil</span>
              <span class="acc-chevron" class:open={explainOpen} aria-hidden="true"></span>
            </button>

            {#if explainOpen}
              <div class="accordion-body">
                {#if detail.jejakAturan.length === 0}
                  <p class="muted-note">Penjelasan rinci tidak disertakan sesuai pilihan privasi pasien.</p>
                {:else}
                  <ul class="rule-list">
                    {#each detail.jejakAturan as rule (rule.kode)}
                      <li class="rule-item">
                        <div class="rule-head">
                          <strong class="rule-title">{cleanTechnicalCodes(rule.judul)}</strong>
                        </div>
                        <p class="rule-reason">{cleanTechnicalCodes(rule.alasan)}</p>
                      </li>
                    {/each}
                  </ul>
                {/if}
              </div>
            {/if}
          </article>

          <article class="panel">
            <div class="panel-head">
              <h3>Catatan Tindak Lanjut untuk Pasien</h3>
              <span class="status-pill" class:ditinjau={detail.status === 'Ditinjau'}>
                {detail.status}
              </span>
            </div>

            {#if saveNotice}
              <div class="save-toast" role="status" aria-live="polite">
                <span>{saveNotice}</span>
              </div>
            {/if}

            <form class="note-form" novalidate onsubmit={handleSaveNote}>
              <div class="template-row no-print" role="group" aria-label="Template catatan klinis cepat">
                <span class="tpl-label">Template cepat:</span>
                {#each NOTE_TEMPLATES as tpl (tpl.label)}
                  <button
                    type="button"
                    class="tpl-chip"
                    disabled={saveBusy}
                    onclick={() => applyTemplate(tpl.text)}
                  >
                    + {tpl.label}
                  </button>
                {/each}
              </div>

              <label class="sr-only" for="pakar-followup-note">Catatan tindak lanjut klinis</label>
              <textarea
                id="pakar-followup-note"
                rows="4"
                maxlength="2000"
                placeholder="Tulis saran tindak lanjut, edukasi pemantauan, atau anjuran pemeriksaan fisik (tanpa resep obat/dosis)..."
                bind:value={noteText}
                oninput={() => {
                  if (noteError) noteError = null;
                }}
                disabled={saveBusy}
              ></textarea>

              {#if noteError}
                <p class="note-error" role="alert">{noteError}</p>
              {/if}

              <div class="note-footer">
                <span class="saved-meta">
                  {#if detail.catatanWaktu}
                    Terakhir disimpan: {formatAuditWibTime(detail.catatanWaktu)}
                    {#if detail.catatanOlehNama} oleh {detail.catatanOlehNama}{/if}
                  {:else}
                    Menyimpan catatan akan mengirim notifikasi langsung ke aplikasi Android pasien.
                  {/if}
                </span>

                <button type="submit" class="save-btn" disabled={saveBusy} aria-busy={saveBusy}>
                  {saveBusy ? 'Menyimpan...' : 'Simpan & Kirim Notifikasi'}
                </button>
              </div>
            </form>
          </article>
        </div>
      </div>
    </div>
  {/if}
</section>

<style>
  .detail-section {
    display: flex;
    flex-direction: column;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .empty-card,
  .error-card {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 20px;
    padding: 2rem 1.5rem;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.65rem;
  }

  .empty-card h2,
  .error-card h2 {
    margin: 0;
    font-size: 1.1rem;
  }

  .empty-card p,
  .error-card p {
    margin: 0;
    font-size: 0.88rem;
    color: var(--screna-text-secondary);
  }

  .error-actions {
    display: flex;
    gap: 0.55rem;
  }

  .back-btn,
  .retry-btn {
    padding: 0.5rem 1rem;
    border-radius: 999px;
    border: 1px solid var(--screna-accent-border);
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    font: 600 0.84rem var(--screna-font);
    cursor: pointer;
  }

  .detail-shell {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
  }

  .detail-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem 1rem;
    flex-wrap: wrap;
  }

  .header-left {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .header-left h2 {
    margin: 0 0 0.15rem;
    font-size: 1.12rem;
    font-weight: 800;
  }

  .header-meta {
    margin: 0;
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
  }

  .header-right {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .back-chip {
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-primary);
    border-radius: 999px;
    padding: 0.42rem 0.85rem;
    font: 600 0.8rem/1 var(--screna-font);
    cursor: pointer;
  }

  .code-pill {
    font-family: var(--font-mono);
    font-size: 0.78rem;
    font-weight: 700;
    padding: 0.25rem 0.65rem;
    border-radius: 999px;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
  }

  .access-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.25rem 0.75rem;
    border-radius: 999px;
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    font-size: 0.78rem;
    font-weight: 700;
  }

  .detail-grid {
    display: grid;
    grid-template-columns: 1.04fr 1fr;
    gap: 1.1rem;
    align-items: start;
  }

  .col-stack {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
  }

  .panel {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 20px;
    padding: 1.25rem 1.35rem;
    box-shadow: var(--screna-shadow-sm);
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .panel-head h3 {
    margin: 0;
    font-size: 0.98rem;
    font-weight: 700;
  }

  .sub-chip {
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
    background: var(--screna-surface-2);
    padding: 0.2rem 0.6rem;
    border-radius: 999px;
  }

  .muted-note {
    margin: 0;
    font-size: 0.84rem;
    color: var(--screna-text-secondary);
  }

  .symptom-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
  }

  .symptom-list li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.62rem 0;
    border-bottom: 1px solid var(--garis-lembut);
    font-size: 0.86rem;
  }

  .symptom-list li:last-child {
    border-bottom: none;
  }

  .sym-label {
    color: var(--screna-text);
    line-height: 1.4;
  }

  .sym-answer {
    font-size: 0.77rem;
    font-weight: 700;
    padding: 0.22rem 0.65rem;
    border-radius: 999px;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .sym-answer.red {
    background: var(--t1-latar);
    color: var(--t1-teks);
  }

  .sym-answer.yes {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .sym-answer.maybe {
    background: var(--t2-latar);
    color: var(--t2-teks);
  }

  .sym-answer.no {
    background: var(--screna-surface-2);
    color: var(--screna-text-secondary);
  }

  .facts-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.75rem;
  }

  .fact-card {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 14px;
    padding: 0.8rem 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.22rem;
  }

  .fact-card.safe {
    background: var(--t3-latar);
    border-color: var(--t3-garis);
    color: var(--t3-teks);
  }

  .fact-card.warn {
    background: var(--t1-latar);
    border-color: var(--t1-garis);
    color: var(--t1-teks);
  }

  .fact-label {
    font-size: 0.74rem;
    font-weight: 600;
    opacity: 0.85;
  }

  .fact-value {
    font-size: 0.86rem;
    font-weight: 700;
  }

  .extra-clinical {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 0.65rem;
    padding-top: 0.6rem;
    border-top: 1px solid var(--garis-lembut);
  }

  .clinical-item {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }

  .clinical-item span {
    font-size: 0.74rem;
    color: var(--screna-text-secondary);
  }

  .clinical-item strong {
    font-size: 0.85rem;
  }

  .triage-card {
    border-radius: 20px;
    padding: 1.25rem 1.35rem;
    border: 1px solid;
  }

  .triage-card.t1 {
    background: var(--t1-latar);
    border-color: var(--t1-garis);
    color: var(--t1-teks);
  }

  .triage-card.t2 {
    background: var(--t2-latar);
    border-color: var(--t2-garis);
    color: var(--t2-teks);
  }

  .triage-card.t3 {
    background: var(--t3-latar);
    border-color: var(--t3-garis);
    color: var(--t3-teks);
  }

  .triage-kicker {
    display: block;
    font-size: 0.72rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    opacity: 0.85;
    margin-bottom: 0.2rem;
  }

  .triage-copy h3 {
    margin: 0 0 0.25rem;
    font-size: 1.15rem;
    font-weight: 800;
    color: inherit;
  }

  .suspected-line {
    margin: 0;
    font-size: 0.88rem;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .cf-pill {
    padding: 0.14rem 0.55rem;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.55);
    font-size: 0.76rem;
    font-weight: 800;
  }

  .skip-note {
    margin: 0.45rem 0 0;
    font-size: 0.8rem;
    font-weight: 600;
    opacity: 0.9;
  }

  .cf-list {
    margin-top: 0.65rem;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .cf-row {
    display: grid;
    grid-template-columns: minmax(120px, 1.3fr) 1fr 40px;
    align-items: center;
    gap: 0.6rem;
    font-size: 0.8rem;
  }

  .cf-track {
    height: 7px;
    border-radius: 999px;
    background: rgba(15, 23, 42, 0.12);
    overflow: hidden;
  }

  .cf-fill {
    height: 100%;
    border-radius: 999px;
    background: currentColor;
  }

  .triggers-wrap {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    padding-top: 0.6rem;
    border-top: 1px solid var(--garis-lembut);
  }

  .trigger-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .trigger-chip {
    padding: 0.22rem 0.65rem;
    border-radius: 999px;
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    font-size: 0.76rem;
    font-weight: 700;
  }

  .accordion-panel {
    padding: 0;
    gap: 0;
    overflow: hidden;
  }

  .accordion-trigger {
    width: 100%;
    border: none;
    background: var(--screna-surface);
    padding: 1.05rem 1.35rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    cursor: pointer;
    color: var(--screna-primary);
    font: 700 0.94rem/1.2 var(--screna-font);
    text-align: left;
  }

  .acc-chevron {
    width: 0.5rem;
    height: 0.5rem;
    border-right: 2px solid var(--screna-primary);
    border-bottom: 2px solid var(--screna-primary);
    transform: rotate(45deg);
    transition: transform 0.2s ease;
  }

  .acc-chevron.open {
    transform: rotate(-135deg);
  }

  .accordion-body {
    padding: 0 1.35rem 1.2rem;
    border-top: 1px solid var(--garis-lembut);
  }

  .rule-list {
    list-style: none;
    margin: 0.85rem 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  .rule-item {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 13px;
    padding: 0.78rem 0.92rem;
  }

  .rule-head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-bottom: 0.25rem;
  }

  .rule-code {
    font-family: var(--font-mono);
    font-size: 0.74rem;
    font-weight: 700;
    color: var(--nila-gelap);
    background: var(--screna-accent-bg);
    padding: 0.14rem 0.48rem;
    border-radius: 6px;
  }

  .rule-title {
    font-size: 0.85rem;
  }

  .rule-reason {
    margin: 0;
    font-size: 0.82rem;
    line-height: 1.5;
    color: var(--screna-text-secondary);
    max-width: none;
  }

  .status-pill {
    font-size: 0.75rem;
    font-weight: 700;
    padding: 0.2rem 0.65rem;
    border-radius: 999px;
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .status-pill.ditinjau {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .save-toast {
    padding: 0.75rem 0.95rem;
    border-radius: 12px;
    background: var(--t3-latar);
    border: 1px solid var(--t3-garis);
    color: var(--t3-teks);
    font-size: 0.84rem;
    font-weight: 600;
  }

  .note-form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .note-error {
    margin: 0;
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--t1-teks);
  }

  .note-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .saved-meta {
    font-size: 0.79rem;
    color: var(--screna-text-secondary);
    flex: 1;
    min-width: 180px;
  }

  .save-btn {
    min-height: 42px;
    padding: 0.55rem 1.2rem;
    border-radius: 999px;
    border: none;
    background: var(--screna-primary-gradient);
    color: #ffffff;
    font: 700 0.85rem/1 var(--screna-font);
    cursor: pointer;
    box-shadow: 0 6px 16px rgba(14, 165, 233, 0.24);
  }

  .save-btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  @media (max-width: 960px) {
    .detail-grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 600px) {
    .facts-grid {
      grid-template-columns: 1fr;
    }
  }

  .print-btn {
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
    border-radius: 999px;
    padding: 0.34rem 0.85rem;
    font: 700 0.78rem/1 var(--screna-font);
    cursor: pointer;
  }

  .print-btn:hover {
    background: var(--screna-accent-soft);
    border-color: var(--screna-accent-border);
    color: var(--screna-primary);
  }

  .sym-group {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .sym-group.danger-group {
    background: var(--t1-latar);
    border: 1px solid var(--t1-garis);
    border-radius: 14px;
    padding: 0.75rem 0.9rem;
  }

  .sg-title {
    font-size: 0.75rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--screna-text-secondary);
  }

  .sg-title.danger {
    color: var(--t1-teks);
  }

  .denied-wrap {
    border-top: 1px solid var(--garis-lembut);
    padding-top: 0.6rem;
  }

  .denied-toggle {
    width: 100%;
    border: none;
    background: none;
    padding: 0.3rem 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font: 700 0.8rem/1.2 var(--screna-font);
    color: var(--screna-text-secondary);
    cursor: pointer;
  }

  .acc-chevron.small {
    width: 0.42rem;
    height: 0.42rem;
    border-color: var(--screna-text-secondary);
  }

  .denied-list {
    margin-top: 0.35rem;
  }

  .template-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .tpl-label {
    font-size: 0.74rem;
    font-weight: 700;
    color: var(--screna-text-secondary);
  }

  .tpl-chip {
    border: 1px solid var(--screna-accent-border);
    background: var(--screna-accent-soft);
    color: var(--nila-gelap);
    border-radius: 999px;
    padding: 0.24rem 0.65rem;
    font: 700 0.73rem/1.2 var(--screna-font);
    cursor: pointer;
  }

  .tpl-chip:hover:not(:disabled) {
    background: var(--screna-accent-bg);
  }

  @media print {
    .no-print {
      display: none !important;
    }
    .detail-grid {
      grid-template-columns: 1fr;
    }
    .panel,
    .triage-card {
      box-shadow: none;
      break-inside: avoid;
    }
  }
</style>
