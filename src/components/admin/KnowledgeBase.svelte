<script lang="ts">
  import { errorMessage } from '../../lib/api';
  import {
    fetchAdminKnowledgeBase,
    publishAdminKbCondition,
    runAdminKbRegression,
    type ConditionReleaseItem,
    type KbRegressionSummary,
  } from '../../lib/adminKnowledgeBase';
  import { formatWibTimestamp } from '../../lib/adminOverview';

  interface Props {
    searchQuery?: string;
    onDataChanged?: () => void;
  }

  let { searchQuery = '', onDataChanged }: Props = $props();

  let items = $state<ConditionReleaseItem[]>([]);
  let lastRegression = $state<KbRegressionSummary | null>(null);
  let loading = $state(true);
  let regressionBusy = $state(false);
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);

  let publishTarget = $state<ConditionReleaseItem | null>(null);
  let publishBusy = $state(false);

  let lastQueryKey = '\0';
  let requestSeq = 0;

  async function loadKnowledgeBase(q = searchQuery) {
    const seq = ++requestSeq;
    loading = true;
    error = null;
    try {
      const res = await fetchAdminKnowledgeBase(q);
      if (seq !== requestSeq) return;
      items = res.items;
      if (res.lastRegression) lastRegression = res.lastRegression;
    } catch (err) {
      if (seq !== requestSeq) return;
      error = errorMessage(err);
    } finally {
      if (seq === requestSeq) loading = false;
    }
  }

  $effect(() => {
    const key = searchQuery.trim();
    if (key !== lastQueryKey) {
      lastQueryKey = key;
      void loadKnowledgeBase(key);
    }
  });

  function canPublish(item: ConditionReleaseItem): boolean {
    return item.status === 'Tervalidasi' && item.regressionPassed !== false;
  }

  function disabledTooltip(item: ConditionReleaseItem): string | undefined {
    if (item.status === 'Draf') return 'Versi Draf belum divalidasi oleh Pakar.';
    if (item.status === 'Terbit') return 'Versi ini sudah diterbitkan.';
    if (item.regressionPassed === false) return 'Publikasi ditahan karena uji regresi gagal. Diperlukan revisi Pakar.';
    return undefined;
  }

  async function handleRunRegression() {
    if (regressionBusy) return;
    regressionBusy = true;
    error = null;
    notice = null;
    try {
      const res = await runAdminKbRegression();
      lastRegression = res.report;
      await loadKnowledgeBase(searchQuery);
      onDataChanged?.();
      if (res.report.passed) {
        notice = `Uji regresi selesai: ${res.report.passedCases}/${res.report.totalCases} kasus lulus (akurasi triase ${res.report.triageAccuracy}%, sensitivitas red flag ${res.report.redFlagSensitivity}%).`;
      } else {
        error =
          'Uji regresi menemukan ketidaksesuaian keselamatan klinis. Publikasi ditahan dan diperlukan revisi oleh Pakar.';
      }
    } catch (err) {
      error = errorMessage(err);
    } finally {
      regressionBusy = false;
    }
  }

  function openPublishModal(item: ConditionReleaseItem) {
    if (!canPublish(item)) return;
    publishTarget = item;
  }

  function closePublishModal() {
    if (publishBusy) return;
    publishTarget = null;
  }

  async function confirmPublish() {
    if (!publishTarget || publishBusy) return;
    publishBusy = true;
    error = null;
    notice = null;
    try {
      const res = await publishAdminKbCondition(publishTarget.code);
      notice = res.message;
      publishTarget = null;
      await loadKnowledgeBase(searchQuery);
      onDataChanged?.();
    } catch (err) {
      error = errorMessage(err);
      publishTarget = null;
    } finally {
      publishBusy = false;
    }
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && publishTarget && !publishBusy) {
      closePublishModal();
    }
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<section class="kb-section" aria-labelledby="kb-heading">
  <header class="section-header">
    <h2 id="kb-heading">Basis Pengetahuan</h2>
    <p class="section-subtitle">
      Kelola rilis versi aturan klinis untuk 5 kondisi pencernaan utama. Publikasi hanya aktif untuk versi berstatus
      Tervalidasi.
    </p>
    <div class="header-action">
      <button type="button" class="regression-btn" disabled={regressionBusy} onclick={handleRunRegression}>
        {#if regressionBusy}
          <span class="btn-spinner" aria-hidden="true"></span>
          <span>Menjalankan Uji Regresi...</span>
        {:else}
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <rect x="2.75" y="2.75" width="14.5" height="14.5" rx="3.5" stroke="currentColor" stroke-width="1.6" />
            <path
              d="M6.5 10.25L8.9 12.6L13.75 7.6"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          <span>Jalankan Uji Regresi</span>
        {/if}
      </button>
    </div>
  </header>

  {#if notice}
    <div class="toast success" role="status" aria-live="polite">
      <div class="toast-body">
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="10" r="8.25" stroke="currentColor" stroke-width="1.6" />
          <path d="M6.75 10.25L9 12.5L13.5 7.75" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span>{notice}</span>
      </div>
      <button type="button" class="toast-close" aria-label="Tutup notifikasi" onclick={() => (notice = null)}>
        &times;
      </button>
    </div>
  {/if}

  {#if error}
    <div class="toast danger" role="alert">
      <div class="toast-body">
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="10" r="8.25" stroke="currentColor" stroke-width="1.6" />
          <path d="M10 6.25V10.75" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
          <circle cx="10" cy="13.5" r="0.95" fill="currentColor" />
        </svg>
        <span>{error}</span>
      </div>
      <button type="button" class="retry-link" onclick={() => loadKnowledgeBase(searchQuery)}>Muat ulang</button>
    </div>
  {/if}

  {#if lastRegression}
    <div
      class="regression-card"
      class:passed={lastRegression.passed}
      class:failed={!lastRegression.passed}
      role="region"
      aria-label="Ringkasan hasil uji regresi"
    >
      <div class="reg-head">
        <div class="reg-title-row">
          <span class="reg-pill">{lastRegression.passed ? 'Uji Regresi Lulus' : 'Uji Regresi Gagal — Perlu Revisi Pakar'}</span>
          {#if lastRegression.testedTargets.length > 0}
            <span class="reg-targets">Versi teruji: {lastRegression.testedTargets.join(', ')}</span>
          {/if}
        </div>
        <span class="reg-time">{formatWibTimestamp(lastRegression.executedAt)}</span>
      </div>

      <div class="reg-metrics">
        <div class="reg-metric">
          <span class="reg-metric-label">Kasus Uji Lulus</span>
          <strong>{lastRegression.passedCases} / {lastRegression.totalCases}</strong>
          <small>{lastRegression.tcPassed}/{lastRegression.tcTotal} test case &bull; {lastRegression.vignettePassed}/{lastRegression.vignetteTotal} vinyet</small>
        </div>
        <div class="reg-metric">
          <span class="reg-metric-label">Akurasi Triase</span>
          <strong>{lastRegression.triageAccuracy}%</strong>
          <small>Ambang minimum &ge; 90%</small>
        </div>
        <div class="reg-metric">
          <span class="reg-metric-label">Sensitivitas Red Flag</span>
          <strong>{lastRegression.redFlagSensitivity}%</strong>
          <small>Wajib 100% deterministik</small>
        </div>
      </div>
    </div>
  {/if}

  {#if loading && items.length === 0}
    <div class="cards-stack" aria-busy="true" aria-label="Memuat daftar kondisi basis pengetahuan">
      {#each [1, 2, 3, 4, 5] as row (row)}
        <div class="condition-card skeleton">
          <div class="card-info">
            <div class="sk sk-title"></div>
            <div class="sk sk-desc"></div>
          </div>
          <div class="sk sk-btn"></div>
        </div>
      {/each}
    </div>
  {:else if items.length === 0}
    <div class="empty-card">
      <h3>Kondisi tidak ditemukan</h3>
      <p>Tidak ada kondisi pencernaan atau nomor versi yang cocok dengan kata kunci "{searchQuery.trim()}".</p>
    </div>
  {:else}
    <div class="cards-stack">
      {#each items as item (item.code)}
        <article class="condition-card">
          <div class="card-info">
            <div class="card-title-row">
              <h3>{item.name}</h3>
              <span class="version-chip">{item.version}</span>
              {#if item.status === 'Tervalidasi'}
                <span class="status-badge validated">Tervalidasi</span>
              {:else if item.status === 'Terbit'}
                <span class="status-badge published">Terbit</span>
              {:else}
                <span class="status-badge draft">Draf</span>
              {/if}
            </div>
            <p class="card-summary">{item.summary}</p>
            {#if item.regressionPassed === false}
              <p class="revision-note">Uji regresi gagal — publikasi ditahan hingga Pakar melakukan revisi.</p>
            {/if}
          </div>

          <div class="card-action">
            <button
              type="button"
              class="publish-btn"
              disabled={!canPublish(item)}
              title={disabledTooltip(item)}
              onclick={() => openPublishModal(item)}
            >
              Publikasikan Versi
            </button>
          </div>
        </article>
      {/each}
    </div>
  {/if}
</section>

{#if publishTarget}
  <div
    class="modal-overlay"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) closePublishModal();
    }}
  >
    <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="publish-modal-title">
      <div class="modal-head">
        <h3 id="publish-modal-title">Konfirmasi Publikasi Versi</h3>
        <button
          type="button"
          class="modal-x"
          aria-label="Tutup dialog"
          disabled={publishBusy}
          onclick={closePublishModal}
        >
          &times;
        </button>
      </div>

      <p class="modal-desc">
        Publikasikan aturan klinis <strong>{publishTarget.name} {publishTarget.version}</strong> ({publishTarget.activeRulesCount}
        aturan aktif)? Setelah diterbitkan, status berubah menjadi <strong>Terbit</strong> dan aktivitas ini akan dicatat ke
        <strong>log_audit</strong>.
      </p>

      <div class="modal-actions">
        <button type="button" class="btn-cancel" disabled={publishBusy} onclick={closePublishModal}>Batal</button>
        <button type="button" class="btn-confirm-teal" disabled={publishBusy} onclick={confirmPublish}>
          {publishBusy ? 'Mempublikasikan...' : 'Publikasikan Versi'}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .kb-section {
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .section-header {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .section-header h2 {
    margin: 0;
    font-size: 1.15rem;
    font-weight: 700;
    color: #1f2933;
    letter-spacing: -0.01em;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .section-subtitle {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.5;
    color: #616e7c;
    max-width: 74ch;
  }

  .header-action {
    margin-top: 0.55rem;
  }

  .regression-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.62rem 1.05rem;
    border-radius: 10px;
    border: 1.5px solid #0e7c7b;
    background: #ffffff;
    color: #0e7c7b;
    font: 600 0.88rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
    transition:
      background-color 0.15s ease,
      color 0.15s ease;
  }

  .regression-btn:hover:not(:disabled) {
    background: #e6f4f3;
  }

  .regression-btn:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }

  .regression-btn svg {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
  }

  .btn-spinner {
    width: 15px;
    height: 15px;
    border: 2px solid rgba(14, 124, 123, 0.25);
    border-top-color: #0e7c7b;
    border-radius: 50%;
    animation: kb-spin 0.75s linear infinite;
  }

  @keyframes kb-spin {
    to {
      transform: rotate(360deg);
    }
  }

  .toast {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.85rem 1.05rem;
    border-radius: 11px;
    font-size: 0.88rem;
    font-weight: 600;
  }

  .toast.success {
    background: #e8f5e9;
    border: 1px solid #c8e6c9;
    color: #2e7d32;
  }

  .toast.danger {
    background: #fdecea;
    border: 1px solid #f5c6cb;
    color: #c62828;
  }

  .toast-body {
    display: flex;
    align-items: center;
    gap: 0.55rem;
  }

  .toast-body svg {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
  }

  .toast-close {
    border: none;
    background: none;
    color: inherit;
    font-size: 1.25rem;
    line-height: 1;
    cursor: pointer;
    padding: 0 0.25rem;
  }

  .retry-link {
    border: 1px solid currentColor;
    background: #ffffff;
    color: inherit;
    border-radius: 7px;
    padding: 0.35rem 0.7rem;
    font: 600 0.8rem var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
  }

  .regression-card {
    border-radius: 14px;
    padding: 1.1rem 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    background: #ffffff;
    border: 1px solid #e4e9ef;
  }

  .regression-card.passed {
    background: #f5fbf6;
    border-color: #c8e6c9;
  }

  .regression-card.failed {
    background: #fff6f5;
    border-color: #f5c6cb;
  }

  .reg-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    flex-wrap: wrap;
  }

  .reg-title-row {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
  }

  .reg-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.24rem 0.68rem;
    border-radius: 999px;
    font-size: 0.78rem;
    font-weight: 700;
  }

  .regression-card.passed .reg-pill {
    background: #e8f5e9;
    color: #2e7d32;
  }

  .regression-card.failed .reg-pill {
    background: #fdecea;
    color: #c62828;
  }

  .reg-targets,
  .reg-time {
    font-size: 0.8rem;
    color: #616e7c;
  }

  .reg-metrics {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.85rem;
  }

  .reg-metric {
    background: #ffffff;
    border: 1px solid #e4e9ef;
    border-radius: 10px;
    padding: 0.75rem 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }

  .reg-metric-label {
    font-size: 0.76rem;
    font-weight: 600;
    color: #616e7c;
  }

  .reg-metric strong {
    font-size: 1.25rem;
    font-weight: 800;
    color: #1f2933;
    font-variant-numeric: tabular-nums;
  }

  .reg-metric small {
    font-size: 0.75rem;
    color: #616e7c;
  }

  .cards-stack {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .condition-card {
    background: #ffffff;
    border: 1px solid #e4e9ef;
    border-radius: 14px;
    padding: 1.2rem 1.35rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem 1.5rem;
    box-shadow: 0 1px 3px rgba(31, 41, 51, 0.03);
    transition: border-color 0.15s ease;
  }

  .condition-card:hover {
    border-color: #cbd5e1;
  }

  .card-info {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    min-width: 0;
  }

  .card-title-row {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    flex-wrap: wrap;
  }

  .card-title-row h3 {
    margin: 0;
    font-size: 1.02rem;
    font-weight: 700;
    color: #1f2933;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .version-chip {
    display: inline-flex;
    align-items: center;
    font-family: var(--font-mono);
    font-size: 0.78rem;
    font-weight: 600;
    color: #334e68;
    background: #f1f5f9;
    border: 1px solid #e2e8f0;
    padding: 0.16rem 0.52rem;
    border-radius: 7px;
  }

  .status-badge {
    display: inline-flex;
    align-items: center;
    padding: 0.2rem 0.62rem;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 700;
  }

  .status-badge.validated {
    background: #e6f4f3;
    color: #0e7c7b;
    border: 1px solid #b8dfdd;
  }

  .status-badge.published {
    background: #e8f5e9;
    color: #2e7d32;
    border: 1px solid #c8e6c9;
  }

  .status-badge.draft {
    background: #f1f5f9;
    color: #52606d;
    border: 1px solid #dce3ea;
  }

  .card-summary {
    margin: 0;
    font-size: 0.87rem;
    line-height: 1.5;
    color: #616e7c;
    max-width: none;
  }

  .revision-note {
    margin: 0.15rem 0 0;
    font-size: 0.8rem;
    font-weight: 600;
    color: #c62828;
  }

  .card-action {
    flex-shrink: 0;
  }

  .publish-btn {
    min-height: 40px;
    padding: 0.55rem 1.05rem;
    border-radius: 9px;
    border: 1px solid #0e7c7b;
    background: #0e7c7b;
    color: #ffffff;
    font: 600 0.85rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    white-space: nowrap;
    cursor: pointer;
    transition: background-color 0.15s ease;
  }

  .publish-btn:hover:not(:disabled) {
    background: #0b6362;
  }

  .publish-btn:disabled {
    background: #f1f5f9;
    border-color: #dce3ea;
    color: #9aa5b1;
    cursor: not-allowed;
  }

  .empty-card {
    background: #ffffff;
    border: 1px dashed #cbd5e1;
    border-radius: 14px;
    padding: 2.25rem 1.5rem;
    text-align: center;
  }

  .empty-card h3 {
    margin: 0 0 0.35rem;
    font-size: 1rem;
    color: #1f2933;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .empty-card p {
    margin: 0 auto;
    font-size: 0.86rem;
    color: #616e7c;
  }

  /* Skeleton */
  .skeleton {
    pointer-events: none;
  }

  .sk {
    border-radius: 7px;
    background: linear-gradient(90deg, #edf1f5 25%, #f6f8fa 50%, #edf1f5 75%);
    background-size: 200% 100%;
    animation: kb-shimmer 1.3s ease infinite;
  }

  .sk-title {
    width: 240px;
    height: 18px;
  }

  .sk-desc {
    width: 440px;
    max-width: 100%;
    height: 13px;
  }

  .sk-btn {
    width: 145px;
    height: 38px;
    border-radius: 9px;
  }

  @keyframes kb-shimmer {
    from {
      background-position: 200% 0;
    }
    to {
      background-position: -200% 0;
    }
  }

  /* Modal konfirmasi */
  .modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(31, 41, 51, 0.45);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1.25rem;
    z-index: 60;
  }

  .modal-box {
    width: 100%;
    max-width: 450px;
    background: #ffffff;
    border-radius: 16px;
    padding: 1.5rem;
    box-shadow: 0 22px 50px rgba(31, 41, 51, 0.22);
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .modal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .modal-head h3 {
    margin: 0;
    font-size: 1.08rem;
    font-weight: 700;
    color: #1f2933;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .modal-x {
    border: none;
    background: none;
    color: #616e7c;
    font-size: 1.4rem;
    line-height: 1;
    cursor: pointer;
    padding: 0.1rem 0.3rem;
  }

  .modal-desc {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.55;
    color: #52606d;
  }

  .modal-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.65rem;
    margin-top: 0.25rem;
  }

  .btn-cancel {
    border: 1px solid #dce3ea;
    background: #ffffff;
    color: #52606d;
    border-radius: 9px;
    padding: 0.6rem 1.05rem;
    font: 600 0.86rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
  }

  .btn-cancel:hover:not(:disabled) {
    background: #f5f7fa;
  }

  .btn-confirm-teal {
    border: none;
    background: #0e7c7b;
    color: #ffffff;
    border-radius: 9px;
    padding: 0.62rem 1.1rem;
    font: 600 0.86rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
  }

  .btn-confirm-teal:hover:not(:disabled) {
    background: #0b6362;
  }

  .btn-cancel:disabled,
  .btn-confirm-teal:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  @media (max-width: 720px) {
    .condition-card {
      flex-direction: column;
      align-items: flex-start;
    }

    .card-action,
    .publish-btn {
      width: 100%;
    }

    .reg-metrics {
      grid-template-columns: 1fr;
    }
  }
</style>
