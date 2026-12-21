<script lang="ts">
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
  let noteText = $state('');
  let noteError = $state<string | null>(null);
  let saveBusy = $state(false);
  let saveNotice = $state<string | null>(null);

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
      <div class="empty-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <path
            d="M7 4.5H14.5L18.5 8.5V19.5H7C5.9 19.5 5 18.6 5 17.5V6.5C5 5.4 5.9 4.5 7 4.5Z"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linejoin="round"
          />
          <path d="M14 4.5V9H18.5" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
          <path d="M8.5 13H15M8.5 16H13" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
        </svg>
      </div>
      <h2 id="detail-section-title">Detail Skrining Terpilih</h2>
      <p>Pilih salah satu baris aktif pada tabel <strong>Ringkasan Masuk</strong> untuk meninjau jawaban gejala, jejak aturan, dan menulis catatan tindak lanjut.</p>
      {#if showBackButton && onBackToList}
        <button type="button" class="back-btn" onclick={onBackToList}>Kembali ke Ringkasan Masuk</button>
      {/if}
    </div>
  {:else if loading && !detail}
    <div class="detail-shell" aria-busy="true" aria-label="Memuat detail skrining">
      <div class="detail-header">
        <div class="sk sk-head"></div>
        <div class="sk sk-pill"></div>
      </div>
      <div class="detail-grid">
        <div class="col-stack">
          <div class="panel sk-panel"></div>
          <div class="panel sk-panel sm"></div>
        </div>
        <div class="col-stack">
          <div class="panel sk-panel sm"></div>
          <div class="panel sk-panel"></div>
        </div>
      </div>
    </div>
  {:else if loadError}
    <div class="error-card" role="alert">
      <div class="error-copy">
        <h2 id="detail-section-title">Detail Skrining Tidak Dapat Dibuka</h2>
        <p>{loadError}</p>
      </div>
      <div class="error-actions">
        {#if showBackButton && onBackToList}
          <button type="button" class="back-btn" onclick={onBackToList}>Kembali ke Ringkasan Masuk</button>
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
          <h2 id="detail-section-title">
            Detail Skrining Terpilih (Usia {detail.usiaTahun} tahun &bull; {formatPakarDate(detail.tanggal)})
          </h2>
        </div>

        <div class="header-right">
          <span class="access-pill">Sisa akses: {detail.sisaHariAkses} hari</span>
        </div>
      </header>

      <div class="detail-grid">
        <!-- KOLOM KIRI: Jawaban Gejala + Fakta Kontekstual -->
        <div class="col-stack">
          <article class="panel">
            <div class="panel-head">
              <h3>Jawaban Gejala</h3>
              <span class="code-tag">{detail.kode}</span>
            </div>

            <ul class="symptom-list">
              {#each detail.jawabanGejala as sym (sym.kode)}
                {@const tone = answerTone(sym.jawaban, sym.isRedFlag)}
                <li>
                  <span class="sym-label">{sym.label}</span>
                  <span class={`sym-answer ${tone}`}>{sym.jawaban}</span>
                </li>
              {/each}
            </ul>
          </article>

          <article class="panel">
            <div class="panel-head">
              <h3>Fakta Kontekstual</h3>
            </div>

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
                <span class="fact-label">Tanda Waspada</span>
                <strong class="fact-value">{detail.faktaKontekstual.tandaWaspada}</strong>
              </div>
            </div>
          </article>
        </div>

        <!-- KOLOM KANAN: Hasil Triase + Mengapa Hasil Ini + Catatan Tindak Lanjut -->
        <div class="col-stack">
          <article class={`triage-card ${detail.kodeTriase.toLowerCase()}`}>
            <div class="triage-top">
              <div class="triage-icon" aria-hidden="true">
                {#if detail.kodeTriase === 'T1'}
                  <svg viewBox="0 0 24 24" fill="none">
                    <path d="M12 4L21 19.5H3L12 4Z" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" />
                    <path d="M12 9.75V13.75" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" />
                    <circle cx="12" cy="16.5" r="1" fill="currentColor" />
                  </svg>
                {:else if detail.kodeTriase === 'T2'}
                  <svg viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.9" />
                    <path d="M12 7.5V12.25L15 14" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" />
                  </svg>
                {:else}
                  <svg viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.9" />
                    <path d="M8.25 12.25L10.75 14.75L16 9.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                {/if}
              </div>
              <div class="triage-copy">
                <span class="triage-kicker">Hasil Triase</span>
                <h3>{detail.kodeTriase} &bull; {detail.labelTriase}</h3>
                <p class="suspected-line">Dugaan utama: <strong>{detail.dugaanUtama}</strong></p>
              </div>
            </div>
          </article>

          <article class="panel accordion-panel">
            <button
              type="button"
              class="accordion-trigger"
              aria-expanded={explainOpen}
              onclick={() => (explainOpen = !explainOpen)}
            >
              <span class="acc-title">
                <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <circle cx="10" cy="10" r="8" stroke="currentColor" stroke-width="1.6" />
                  <path d="M10 9V13.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                  <circle cx="10" cy="6.4" r="0.9" fill="currentColor" />
                </svg>
                <span>Mengapa hasil ini?</span>
              </span>
              <span class="acc-chevron" class:open={explainOpen} aria-hidden="true"></span>
            </button>

            {#if explainOpen}
              <div class="accordion-body">
                <ul class="rule-list">
                  {#each detail.jejakAturan as rule (rule.kode)}
                    <li class="rule-item">
                      <div class="rule-head">
                        <span class="rule-code">{rule.kode}</span>
                        <strong class="rule-title">{rule.judul}</strong>
                      </div>
                      <p class="rule-reason">{rule.alasan}</p>
                    </li>
                  {/each}
                </ul>
              </div>
            {/if}
          </article>

          <article class="panel">
            <div class="panel-head">
              <h3>Catatan Tindak Lanjut</h3>
              <span class="status-pill" class:ditinjau={detail.status === 'Ditinjau'}>
                {detail.status}
              </span>
            </div>

            {#if saveNotice}
              <div class="save-toast" role="status" aria-live="polite">
                <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <circle cx="10" cy="10" r="8.25" stroke="currentColor" stroke-width="1.6" />
                  <path d="M6.75 10.25L9 12.5L13.5 7.75" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <span>{saveNotice}</span>
              </div>
            {/if}

            <form class="note-form" novalidate onsubmit={handleSaveNote}>
              <label class="sr-only" for="pakar-followup-note">Catatan tindak lanjut klinis</label>
              <textarea
                id="pakar-followup-note"
                rows="4"
                maxlength="2000"
                placeholder="Tulis saran tindak lanjut, edukasi pemantauan, atau jadwal konsultasi lanjutan untuk pasien..."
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
                    Belum ada catatan tindak lanjut tersimpan.
                  {/if}
                </span>

                <button type="submit" class="save-btn" disabled={saveBusy} aria-busy={saveBusy}>
                  {#if saveBusy}
                    <span class="btn-spinner" aria-hidden="true"></span>
                    <span>Menyimpan...</span>
                  {:else}
                    <span>Simpan Catatan</span>
                  {/if}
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

  .detail-shell {
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .detail-header {
    display: flex;
    align-items: center;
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

  .back-chip {
    border: 1px solid #dce7ec;
    background: #ffffff;
    color: #0a7f9d;
    border-radius: 8px;
    padding: 0.4rem 0.75rem;
    font: 600 0.8rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
  }

  .back-chip:hover {
    background: #e6f5f9;
    border-color: #0a7f9d;
  }

  .detail-header h2 {
    margin: 0;
    font-size: 1.1rem;
    font-weight: 700;
    color: #0f172a;
    letter-spacing: -0.01em;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .access-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.28rem 0.72rem;
    border-radius: 999px;
    background: #e6f5f9;
    color: #0a7f9d;
    border: 1px solid #bce1eb;
    font-size: 0.78rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .detail-grid {
    display: grid;
    grid-template-columns: 1.04fr 1fr;
    gap: 1.15rem;
    align-items: start;
  }

  .col-stack {
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .panel {
    background: #ffffff;
    border: 1px solid #e2ecf0;
    border-radius: 14px;
    padding: 1.25rem 1.35rem;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.03);
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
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
    color: #0f172a;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .code-tag {
    font-family: var(--font-mono);
    font-size: 0.76rem;
    font-weight: 600;
    color: #52606d;
    background: #f1f5f9;
    padding: 0.18rem 0.5rem;
    border-radius: 6px;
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
    padding: 0.68rem 0;
    border-bottom: 1px solid #eef2f6;
    font-size: 0.87rem;
  }

  .symptom-list li:first-child {
    padding-top: 0.15rem;
  }

  .symptom-list li:last-child {
    border-bottom: none;
    padding-bottom: 0.1rem;
  }

  .sym-label {
    color: #334e68;
    line-height: 1.4;
  }

  .sym-answer {
    font-size: 0.79rem;
    font-weight: 700;
    padding: 0.22rem 0.6rem;
    border-radius: 999px;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .sym-answer.red {
    background: #fef2f2;
    color: #c62828;
  }

  .sym-answer.yes {
    background: #e6f5f9;
    color: #0a7f9d;
  }

  .sym-answer.maybe {
    background: #fff4e0;
    color: #9a5b00;
  }

  .sym-answer.no {
    background: #f1f5f9;
    color: #475569;
  }

  .facts-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.75rem;
  }

  .fact-card {
    background: #f8fafc;
    border: 1px solid #e2ecf0;
    border-radius: 11px;
    padding: 0.85rem 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .fact-card.safe {
    background: #e8f5e9;
    border-color: #c8e6c9;
  }

  .fact-card.safe .fact-label {
    color: #2e7d32;
  }

  .fact-card.safe .fact-value {
    color: #1b5e20;
  }

  .fact-card.warn {
    background: #fef2f2;
    border-color: #f5c6cb;
  }

  .fact-card.warn .fact-label {
    color: #c62828;
  }

  .fact-card.warn .fact-value {
    color: #8f1d1d;
  }

  .fact-label {
    font-size: 0.74rem;
    font-weight: 600;
    color: #475569;
  }

  .fact-value {
    font-size: 0.88rem;
    font-weight: 700;
    color: #0f172a;
    line-height: 1.35;
  }

  /* Hasil Triase */
  .triage-card {
    border-radius: 14px;
    padding: 1.2rem 1.35rem;
    border: 1px solid;
  }

  .triage-card.t1 {
    background: #fef2f2;
    border-color: #f5c6cb;
    color: #8f1d1d;
  }

  .triage-card.t2 {
    background: #fff4e0;
    border-color: #f5d38c;
    color: #7c4700;
  }

  .triage-card.t3 {
    background: #e8f5e9;
    border-color: #c8e6c9;
    color: #1b5e20;
  }

  .triage-top {
    display: flex;
    align-items: flex-start;
    gap: 0.9rem;
  }

  .triage-icon {
    width: 42px;
    height: 42px;
    border-radius: 11px;
    background: rgba(255, 255, 255, 0.72);
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .triage-card.t1 .triage-icon {
    color: #c62828;
  }

  .triage-card.t2 .triage-icon {
    color: #e08e0b;
  }

  .triage-card.t3 .triage-icon {
    color: #2e7d32;
  }

  .triage-icon svg {
    width: 24px;
    height: 24px;
  }

  .triage-kicker {
    display: block;
    font-size: 0.74rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    opacity: 0.85;
    margin-bottom: 0.15rem;
  }

  .triage-copy h3 {
    margin: 0 0 0.3rem;
    font-size: 1.12rem;
    font-weight: 800;
    color: inherit;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .suspected-line {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.45;
  }

  /* Explanation accordion */
  .accordion-panel {
    padding: 0;
    gap: 0;
    overflow: hidden;
  }

  .accordion-trigger {
    width: 100%;
    border: none;
    background: #ffffff;
    padding: 1.05rem 1.35rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    cursor: pointer;
    color: #0f172a;
    font: 700 0.95rem/1.2 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    text-align: left;
  }

  .accordion-trigger:hover {
    background: #f9fbfc;
  }

  .acc-title {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    color: #0a7f9d;
  }

  .acc-title svg {
    width: 19px;
    height: 19px;
    flex-shrink: 0;
  }

  .acc-chevron {
    width: 0.5rem;
    height: 0.5rem;
    border-right: 2px solid #0a7f9d;
    border-bottom: 2px solid #0a7f9d;
    transform: rotate(45deg) translate(-1px, -2px);
    transition: transform 0.2s ease;
    flex-shrink: 0;
  }

  .acc-chevron.open {
    transform: rotate(-135deg) translate(-1px, -2px);
  }

  .accordion-body {
    padding: 0 1.35rem 1.2rem;
    border-top: 1px solid #eef2f6;
  }

  .rule-list {
    list-style: none;
    margin: 0.9rem 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .rule-item {
    background: #f8fafc;
    border: 1px solid #e2ecf0;
    border-radius: 10px;
    padding: 0.8rem 0.95rem;
  }

  .rule-head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-bottom: 0.28rem;
  }

  .rule-code {
    font-family: var(--font-mono);
    font-size: 0.75rem;
    font-weight: 700;
    color: #0a7f9d;
    background: #e6f5f9;
    padding: 0.14rem 0.48rem;
    border-radius: 6px;
  }

  .rule-title {
    font-size: 0.86rem;
    color: #0f172a;
  }

  .rule-reason {
    margin: 0;
    font-size: 0.83rem;
    line-height: 1.5;
    color: #52606d;
    max-width: none;
  }

  /* Catatan tindak lanjut */
  .status-pill {
    font-size: 0.75rem;
    font-weight: 700;
    padding: 0.2rem 0.6rem;
    border-radius: 999px;
    background: #ebf5ff;
    color: #1d4ed8;
    border: 1px solid #bfdbfe;
  }

  .status-pill.ditinjau {
    background: #e8f5e9;
    color: #2e7d32;
    border-color: #c8e6c9;
  }

  .save-toast {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 0.9rem;
    border-radius: 10px;
    background: #e8f5e9;
    border: 1px solid #c8e6c9;
    color: #2e7d32;
    font-size: 0.85rem;
    font-weight: 600;
  }

  .save-toast svg {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
  }

  .note-form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .note-form textarea {
    width: 100%;
    min-height: 108px;
    padding: 0.75rem 0.9rem;
    border: 1.5px solid #dce7ec;
    border-radius: 10px;
    background: #ffffff;
    color: #0f172a;
    font: 400 0.89rem/1.5 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    resize: vertical;
  }

  .note-form textarea:focus {
    outline: none;
    border-color: #0a7f9d;
    box-shadow: 0 0 0 3px rgba(10, 127, 157, 0.14);
  }

  .note-error {
    margin: 0;
    font-size: 0.82rem;
    font-weight: 600;
    color: #c62828;
  }

  .note-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1rem;
    flex-wrap: wrap;
  }

  .saved-meta {
    font-size: 0.78rem;
    color: #475569;
  }

  .save-btn {
    min-height: 40px;
    padding: 0.55rem 1.15rem;
    border: none;
    border-radius: 9px;
    background: #0a7f9d;
    color: #ffffff;
    font: 600 0.86rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    cursor: pointer;
    transition: background-color 0.15s ease;
  }

  .save-btn:hover:not(:disabled) {
    background: #086982;
  }

  .save-btn:disabled {
    background: #6fafc0;
    cursor: not-allowed;
  }

  .btn-spinner {
    width: 15px;
    height: 15px;
    border: 2px solid rgba(255, 255, 255, 0.35);
    border-top-color: #ffffff;
    border-radius: 50%;
    animation: det-spin 0.75s linear infinite;
  }

  @keyframes det-spin {
    to {
      transform: rotate(360deg);
    }
  }

  /* Empty & error states */
  .empty-card,
  .error-card {
    background: #ffffff;
    border: 1px dashed #cbd5e1;
    border-radius: 14px;
    padding: 2rem 1.5rem;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.6rem;
  }

  .error-card {
    border-style: solid;
    border-color: #f5c6cb;
    background: #fff7f6;
  }

  .empty-icon {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: #e6f5f9;
    color: #0a7f9d;
    display: grid;
    place-items: center;
  }

  .empty-icon svg {
    width: 22px;
    height: 22px;
  }

  .empty-card h2,
  .error-card h2 {
    margin: 0;
    font-size: 1.06rem;
    color: #0f172a;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .empty-card p,
  .error-card p {
    margin: 0;
    font-size: 0.87rem;
    color: #475569;
    max-width: 50ch;
  }

  .error-actions {
    display: flex;
    gap: 0.6rem;
    margin-top: 0.35rem;
  }

  .back-btn,
  .retry-btn {
    border: 1.5px solid #c2e4ed;
    background: #ffffff;
    color: #0a7f9d;
    border-radius: 9px;
    padding: 0.5rem 0.95rem;
    font: 600 0.84rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
  }

  .back-btn:hover,
  .retry-btn:hover {
    background: #e6f5f9;
    border-color: #0a7f9d;
  }

  /* Skeleton */
  .sk {
    border-radius: 8px;
    background: linear-gradient(90deg, #edf1f5 25%, #f6f8fa 50%, #edf1f5 75%);
    background-size: 200% 100%;
    animation: det-shimmer 1.3s ease infinite;
  }

  .sk-head {
    width: 310px;
    height: 22px;
  }

  .sk-pill {
    width: 125px;
    height: 26px;
    border-radius: 999px;
  }

  .sk-panel {
    min-height: 200px;
  }

  .sk-panel.sm {
    min-height: 120px;
  }

  @keyframes det-shimmer {
    from {
      background-position: 200% 0;
    }
    to {
      background-position: -200% 0;
    }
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
</style>
