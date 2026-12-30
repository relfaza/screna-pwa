<script lang="ts">
  import { onMount } from 'svelte';
  import { formatWaitDuration } from '../../../shared/clinicalLabels';
  import { errorMessage } from '../../lib/api';
  import {
    fetchPakarSummaries,
    formatPakarDate,
    openPakarSummaryByCode,
    type PakarDateSort,
    type PakarStatusFilter,
    type PakarSummaryItem,
    type PakarSummaryStats,
    type PakarTriageFilter,
  } from '../../lib/pakarSummaries';

  interface Props {
    searchQuery?: string;
    selectedId?: number | null;
    refreshKey?: number;
    onSelectSummary: (item: PakarSummaryItem, openDetail?: boolean) => void;
    onStatsChange?: (stats: PakarSummaryStats) => void;
  }

  let { searchQuery = '', selectedId = null, refreshKey = 0, onSelectSummary, onStatsChange }: Props = $props();

  const PAGE_SIZE = 6;

  let statusFilter = $state<PakarStatusFilter>('semua');
  let triageFilter = $state<PakarTriageFilter>('semua');
  let sort = $state<PakarDateSort>('tanggal_desc');
  let page = $state(1);

  let items = $state<PakarSummaryItem[]>([]);
  let total = $state(0);
  let totalPages = $state(1);
  let loading = $state(true);
  let refreshing = $state(false);
  let lastSyncedLabel = $state('');
  let error = $state<string | null>(null);
  let expiredWarning = $state<string | null>(null);

  // Buka langsung lewat kode berbagi SCR-... / HLO-... dari pasien Android
  let shareCodeInput = $state('');
  let openingCode = $state(false);
  let codeError = $state<string | null>(null);

  let lastQueryKey = '\0';
  let lastRefreshKey = 0;
  let didAutoSelect = false;
  let requestSeq = 0;

  async function loadSummaries(targetPage = page, silent = false) {
    const seq = ++requestSeq;
    if (silent) refreshing = true;
    else loading = true;
    error = null;
    try {
      const res = await fetchPakarSummaries({
        status: statusFilter,
        triage: triageFilter,
        q: searchQuery,
        sort,
        page: targetPage,
        pageSize: PAGE_SIZE,
      });
      if (seq !== requestSeq) return;
      items = res.items;
      total = res.total;
      page = res.page;
      totalPages = res.totalPages;
      if (res.stats) onStatsChange?.(res.stats);
      lastSyncedLabel = new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date());
      if (!didAutoSelect && selectedId === null) {
        const firstActive = res.items.find((item) => !item.isExpired);
        if (firstActive) {
          didAutoSelect = true;
          onSelectSummary(firstActive);
        }
      }
    } catch (err) {
      if (seq !== requestSeq) return;
      if (!silent) error = errorMessage(err);
    } finally {
      if (seq === requestSeq) {
        loading = false;
        refreshing = false;
      }
    }
  }

  onMount(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadSummaries(page, true);
      }
    }, 20000);
    return () => window.clearInterval(timer);
  });

  $effect(() => {
    const key = `${statusFilter}|${triageFilter}|${searchQuery.trim()}|${sort}`;
    if (key !== lastQueryKey) {
      lastQueryKey = key;
      page = 1;
      void loadSummaries(1);
    }
  });

  $effect(() => {
    if (refreshKey !== lastRefreshKey) {
      lastRefreshKey = refreshKey;
      void loadSummaries(page);
    }
  });

  const isEmptyView = $derived(!loading && !error && items.length === 0);
  const rangeStart = $derived(isEmptyView || total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1);
  const rangeEnd = $derived(isEmptyView || total === 0 ? 0 : Math.min(page * PAGE_SIZE, total));
  const pageNumbers = $derived(Array.from({ length: totalPages }, (_, i) => i + 1));

  function toggleSort() {
    sort = sort === 'tanggal_desc' ? 'tanggal_asc' : 'tanggal_desc';
  }

  function goToPage(nextPage: number) {
    if (nextPage < 1 || nextPage > totalPages || nextPage === page) return;
    page = nextPage;
    void loadSummaries(nextPage);
  }

  function resetFilters() {
    statusFilter = 'semua';
    triageFilter = 'semua';
    sort = 'tanggal_desc';
    page = 1;
    void loadSummaries(1);
  }

  function handleRowClick(item: PakarSummaryItem) {
    if (item.isExpired) {
      expiredWarning = 'Akses ringkasan ini telah kedaluwarsa atau dicabut oleh pasien.';
      return;
    }
    expiredWarning = null;
    onSelectSummary(item);
  }

  function handleRowKeydown(e: KeyboardEvent, item: PakarSummaryItem) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleRowClick(item);
    }
  }

  async function handleOpenCode(e: SubmitEvent) {
    e.preventDefault();
    const cleaned = shareCodeInput.trim().toUpperCase();
    codeError = null;
    if (!cleaned) {
      codeError = 'Masukkan kode berbagi pasien (contoh: SCR-AB12CD).';
      return;
    }
    openingCode = true;
    try {
      const res = await openPakarSummaryByCode(cleaned);
      shareCodeInput = '';
      onSelectSummary(res.detail);
      void loadSummaries(1);
    } catch (err) {
      codeError = errorMessage(err);
    } finally {
      openingCode = false;
    }
  }
</script>

<section class="summaries-section" aria-labelledby="summaries-heading">
  <div class="section-top">
    <div class="section-copy">
      <h2 id="summaries-heading">Ringkasan Skrining Pasien</h2>
      <p>Daftar kiriman hasil skrining dari aplikasi pasien. Pilih baris atau masukkan kode berbagi saat konsultasi.</p>
    </div>

    <div class="section-controls">
      {#if lastSyncedLabel}
        <span class="sync-stamp">Sinkron {lastSyncedLabel}</span>
      {/if}
      <button
        type="button"
        class="sync-btn"
        disabled={loading || refreshing}
        onclick={() => loadSummaries(page, true)}
      >
        {refreshing ? 'Menyegarkan...' : 'Sinkronkan'}
      </button>
      <label class="select-wrap">
        <span class="sr-only">Filter Status</span>
        <select aria-label="Filter Status" bind:value={statusFilter}>
          <option value="semua">Semua Status</option>
          <option value="Baru">Baru</option>
          <option value="Ditinjau">Ditinjau</option>
        </select>
      </label>
    </div>
  </div>

  <form class="code-opener" novalidate onsubmit={handleOpenCode}>
    <div class="code-copy">
      <strong>Buka dengan Kode Berbagi Pasien</strong>
      <span>Masukkan kode <code>SCR-...</code> yang ditunjukkan pasien saat konsultasi.</span>
    </div>
    <div class="code-inputs">
      <input
        type="text"
        class="code-field"
        placeholder="Contoh: SCR-AB12CD"
        bind:value={shareCodeInput}
        oninput={() => (codeError = null)}
        disabled={openingCode}
      />
      <button type="submit" class="code-btn" disabled={openingCode}>
        {openingCode ? 'Membuka...' : 'Buka Ringkasan'}
      </button>
    </div>
  </form>

  {#if codeError}
    <div class="banner danger" role="alert">
      <span>{codeError}</span>
      <button type="button" class="banner-close" aria-label="Tutup" onclick={() => (codeError = null)}>&times;</button>
    </div>
  {/if}

  {#if expiredWarning}
    <div class="banner warn" role="alert" aria-live="assertive">
      <span>{expiredWarning}</span>
      <button type="button" class="banner-close" aria-label="Tutup peringatan" onclick={() => (expiredWarning = null)}>
        &times;
      </button>
    </div>
  {/if}

  {#if error}
    <div class="banner danger" role="alert">
      <span>{error}</span>
      <button type="button" class="retry-btn" onclick={() => loadSummaries(page)}>Muat ulang</button>
    </div>
  {/if}

  <div class="triage-filter-strip" role="tablist" aria-label="Filter tingkat penanganan">
    {#each [
      { id: 'semua', label: 'Semua Penanganan' },
      { id: 'T1', label: 'Gawat Darurat' },
      { id: 'T2', label: 'Konsultasi Dokter' },
      { id: 'T3', label: 'Perawatan Mandiri' },
    ] as opt (opt.id)}
      <button
        type="button"
        role="tab"
        class="tf-pill"
        class:active={triageFilter === opt.id}
        class:t1={opt.id === 'T1'}
        class:t2={opt.id === 'T2'}
        class:t3={opt.id === 'T3'}
        aria-selected={triageFilter === opt.id}
        onclick={() => (triageFilter = opt.id as PakarTriageFilter)}
      >
        {opt.label}
      </button>
    {/each}
  </div>

  <div class="table-card">
    <div class="table-scroll">
      <table class="summary-table">
        <thead>
          <tr>
            <th>Pasien &amp; Keluhan</th>
            <th>Dugaan Utama</th>
            <th>Kode</th>
            <th>
              <button type="button" class="sort-btn" onclick={toggleSort} aria-label="Urutkan berdasarkan tanggal">
                <span>Tanggal</span>
                <svg class="sort-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M5.5 6.25L8 3.75L10.5 6.25"
                    stroke={sort === 'tanggal_asc' ? 'var(--screna-primary)' : 'currentColor'}
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                  <path
                    d="M5.5 9.75L8 12.25L10.5 9.75"
                    stroke={sort === 'tanggal_desc' ? 'var(--screna-primary)' : 'currentColor'}
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </button>
            </th>
            <th>Penanganan</th>
            <th>Status</th>
            <th class="col-access">Akses &amp; Aksi</th>
          </tr>
        </thead>

        <tbody>
          {#if loading}
            {#each [1, 2, 3] as row (row)}
              <tr aria-hidden="true">
                <td><div class="sk sk-age"></div></td>
                <td><div class="sk sk-date"></div></td>
                <td><div class="sk sk-code"></div></td>
                <td><div class="sk sk-date"></div></td>
                <td><div class="sk sk-triage"></div></td>
                <td><div class="sk sk-status"></div></td>
                <td class="col-access"><div class="sk sk-access"></div></td>
              </tr>
            {/each}
          {:else if isEmptyView}
            <tr>
              <td colspan="7" class="empty-cell">
                <div class="empty-state">
                  <h3>Belum ada ringkasan masuk</h3>
                  <p>
                    {#if searchQuery.trim() || statusFilter !== 'semua' || triageFilter !== 'semua'}
                      Tidak ditemukan ringkasan skrining yang sesuai dengan filter atau pencarian saat ini.
                    {:else}
                      Belum ada pasien yang membagikan ringkasan skrining. Gunakan kolom Kode Berbagi di atas jika pasien
                      membawa kode SCR dari aplikasi Android.
                    {/if}
                  </p>
                  {#if statusFilter !== 'semua' || triageFilter !== 'semua'}
                    <button type="button" class="reset-btn" onclick={resetFilters}>Tampilkan semua ringkasan</button>
                  {/if}
                </div>
              </td>
            </tr>
          {:else}
            {#each items as item (item.id)}
              <tr
                class="clickable-row"
                class:selected={!item.isExpired && selectedId === item.id}
                class:expired={item.isExpired}
                tabindex="0"
                role="button"
                aria-pressed={!item.isExpired && selectedId === item.id}
                onclick={() => handleRowClick(item)}
                onkeydown={(e) => handleRowKeydown(e, item)}
              >
                <td>
                  <div class="age-cell">
                    <span class="age-value">
                      {item.pasienNama}
                      {#if item.usiaTahun !== null}
                        <span class="age-meta">({item.usiaTahun} th)</span>
                      {/if}
                    </span>
                    <span class="age-sub">
                      {item.keluhanUtama}
                      {#if item.kelompokRentan}
                        <span class="mini-flag">Rentan</span>
                      {/if}
                      {#if item.adaTandaBahaya}
                        <span class="mini-flag danger">Bahaya</span>
                      {/if}
                    </span>
                  </div>
                </td>

                <td class="suspected-cell">{item.dugaanUtama}</td>

                <td><span class="code-pill">{item.kode}</span></td>

                <td class="date-cell">
                  <div>{formatPakarDate(item.tanggal)}</div>
                  {#if !item.isExpired && item.status === 'Baru' && item.menungguMenit !== undefined}
                    <small class="wait-sub">Menunggu {formatWaitDuration(item.menungguMenit)}</small>
                  {/if}
                </td>

                <td>
                  {#if item.kodeTriase === 'T1'}
                    <span class="triage-badge t1">Gawat Darurat</span>
                  {:else if item.kodeTriase === 'T2'}
                    <span class="triage-badge t2">Konsultasi Dokter</span>
                  {:else}
                    <span class="triage-badge t3">Perawatan Mandiri</span>
                  {/if}
                </td>

                <td>
                  <span class="status-badge" class:baru={item.status === 'Baru'} class:ditinjau={item.status === 'Ditinjau'}>
                    {item.status}
                  </span>
                </td>

                <td class="col-access">
                  <div class="access-action-wrap">
                    {#if item.isExpired}
                      <span class="access-expired">
                        {item.alasanKedaluwarsa === 'revoked' ? 'Dicabut pasien' : 'Kedaluwarsa'}
                      </span>
                    {:else}
                      <span class="access-active">{item.sisaHariAkses} hr lagi</span>
                      <button
                        type="button"
                        class="row-open-btn"
                        onclick={(e) => {
                          e.stopPropagation();
                          onSelectSummary(item, true);
                        }}
                      >
                        Tinjau
                      </button>
                    {/if}
                  </div>
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>

    <div class="table-footer">
      <span class="table-count">
        {#if loading}
          Memuat daftar ringkasan...
        {:else if isEmptyView}
          Menampilkan 0 dari 0 ringkasan
        {:else}
          Menampilkan {rangeStart} - {rangeEnd} dari {total} ringkasan
        {/if}
      </span>

      <nav class="pagination" aria-label="Paginasi ringkasan masuk">
        <button
          type="button"
          class="page-btn"
          disabled={loading || isEmptyView || page <= 1}
          onclick={() => goToPage(page - 1)}
        >
          Sebelumnya
        </button>

        {#each pageNumbers as p (p)}
          <button
            type="button"
            class="page-num"
            class:active={p === page && !isEmptyView}
            aria-current={p === page && !isEmptyView ? 'page' : undefined}
            disabled={loading || isEmptyView}
            onclick={() => goToPage(p)}
          >
            {p}
          </button>
        {/each}

        <button
          type="button"
          class="page-btn"
          disabled={loading || isEmptyView || page >= totalPages}
          onclick={() => goToPage(page + 1)}
        >
          Berikutnya
        </button>
      </nav>
    </div>
  </div>
</section>

<style>
  .summaries-section {
    display: flex;
    flex-direction: column;
    gap: 1rem;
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

  .section-top {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem 1.25rem;
    flex-wrap: wrap;
  }

  .section-copy h2 {
    margin: 0 0 0.2rem;
    font-size: 1.2rem;
    font-weight: 800;
    color: var(--screna-text);
    letter-spacing: -0.025em;
  }

  .section-copy p {
    margin: 0;
    font-size: 0.86rem;
    color: var(--screna-text-secondary);
  }

  .section-controls {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    flex-wrap: wrap;
  }

  .sync-stamp {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
  }

  .sync-btn {
    min-height: 38px;
    padding: 0.4rem 0.9rem;
    border-radius: 999px;
    border: 1px solid var(--screna-accent-border);
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    font: 700 0.82rem/1 var(--screna-font);
    cursor: pointer;
  }

  .sync-btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .select-wrap select {
    min-height: 38px;
    height: 38px;
    padding: 0.35rem 2rem 0.35rem 0.9rem;
    border: 1px solid var(--screna-border);
    border-radius: 999px;
    background: var(--screna-surface);
    color: var(--screna-text);
    font: 600 0.84rem/1.2 var(--screna-font);
    width: auto;
    min-width: 150px;
    cursor: pointer;
  }

  .code-opener {
    background: var(--screna-surface);
    border: 1px solid var(--screna-accent-border);
    border-radius: 18px;
    padding: 0.95rem 1.2rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.9rem 1.25rem;
    flex-wrap: wrap;
    box-shadow: var(--screna-shadow-sm);
  }

  .code-copy {
    display: flex;
    flex-direction: column;
    gap: 0.18rem;
  }

  .code-copy strong {
    font-size: 0.9rem;
    color: var(--screna-text);
  }

  .code-copy span {
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
  }

  .code-inputs {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    flex-wrap: wrap;
  }

  .code-field {
    width: 210px;
    min-height: 40px;
    height: 40px;
    padding: 0.4rem 0.9rem;
    border-radius: 999px;
    font-family: var(--font-mono);
    font-size: 0.86rem;
    text-transform: uppercase;
  }

  .code-btn {
    min-height: 40px;
    padding: 0.45rem 1.1rem;
    border-radius: 999px;
    border: none;
    background: var(--screna-primary-gradient);
    color: #ffffff;
    font: 700 0.84rem/1 var(--screna-font);
    cursor: pointer;
    white-space: nowrap;
  }

  .code-btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.82rem 1.05rem;
    border-radius: 14px;
    font-size: 0.86rem;
    font-weight: 600;
  }

  .banner.warn {
    background: var(--t2-latar);
    border: 1px solid var(--t2-garis);
    color: var(--t2-teks);
  }

  .banner.danger {
    background: var(--t1-latar);
    border: 1px solid var(--t1-garis);
    color: var(--t1-teks);
  }

  .banner-close {
    border: none;
    background: none;
    color: inherit;
    font-size: 1.25rem;
    cursor: pointer;
  }

  .retry-btn {
    border: 1px solid currentColor;
    background: var(--screna-surface);
    color: inherit;
    border-radius: 999px;
    padding: 0.32rem 0.8rem;
    font: 600 0.8rem var(--screna-font);
    cursor: pointer;
  }

  .table-card {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 20px;
    overflow: hidden;
    box-shadow: var(--screna-shadow-sm);
  }

  .table-scroll {
    overflow-x: auto;
  }

  .summary-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.87rem;
  }

  .summary-table thead th {
    background: var(--screna-surface-2);
    color: var(--screna-text-secondary);
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    padding: 0.85rem 1.1rem;
    border-bottom: 1px solid var(--screna-border);
    white-space: nowrap;
  }

  .summary-table tbody td {
    padding: 0.92rem 1.1rem;
    border-bottom: 1px solid var(--garis-lembut);
    vertical-align: middle;
    color: var(--screna-text);
  }

  .summary-table tbody tr:last-child td {
    border-bottom: none;
  }

  .clickable-row {
    cursor: pointer;
    transition: background-color 0.14s ease;
  }

  .clickable-row.selected td {
    background: var(--screna-accent-soft);
  }

  .clickable-row.expired td {
    opacity: 0.65;
  }

  .col-access {
    text-align: right;
    white-space: nowrap;
  }

  .sort-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    border: none;
    background: none;
    padding: 0;
    color: inherit;
    font: inherit;
    text-transform: inherit;
    letter-spacing: inherit;
    cursor: pointer;
  }

  .sort-icon {
    width: 15px;
    height: 15px;
  }

  .age-cell {
    display: flex;
    flex-direction: column;
    gap: 0.14rem;
    min-width: 180px;
  }

  .age-value {
    font-weight: 700;
  }

  .age-meta {
    font-weight: 500;
    color: var(--screna-text-secondary);
    font-size: 0.82rem;
  }

  .age-sub {
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
    max-width: 32ch;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .code-pill {
    font-family: var(--font-mono);
    font-size: 0.78rem;
    font-weight: 700;
    padding: 0.2rem 0.55rem;
    border-radius: 8px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    white-space: nowrap;
  }

  .date-cell {
    white-space: nowrap;
    color: var(--screna-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .triage-badge,
  .status-badge,
  .access-expired {
    display: inline-flex;
    align-items: center;
    padding: 0.22rem 0.65rem;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .triage-badge.t1,
  .access-expired {
    background: var(--t1-latar);
    color: var(--t1-teks);
  }

  .triage-badge.t2 {
    background: var(--t2-latar);
    color: var(--t2-teks);
  }

  .triage-badge.t3,
  .status-badge.ditinjau {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .status-badge.baru {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .access-active {
    font-size: 0.82rem;
    font-weight: 700;
    color: var(--screna-primary);
  }

  .empty-cell {
    padding: 2.4rem 1.5rem !important;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 0.45rem;
  }

  .empty-state h3 {
    margin: 0;
    font-size: 1rem;
  }

  .empty-state p {
    margin: 0;
    font-size: 0.85rem;
    color: var(--screna-text-secondary);
    max-width: 52ch;
  }

  .reset-btn {
    margin-top: 0.35rem;
    border: 1px solid var(--screna-accent-border);
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    border-radius: 999px;
    padding: 0.45rem 0.95rem;
    font: 600 0.82rem var(--screna-font);
    cursor: pointer;
  }

  .table-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1rem;
    flex-wrap: wrap;
    padding: 0.85rem 1.15rem;
    border-top: 1px solid var(--screna-border);
    background: var(--screna-surface-2);
  }

  .table-count {
    font-size: 0.82rem;
    color: var(--screna-text-secondary);
  }

  .pagination {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }

  .page-btn,
  .page-num {
    min-height: 34px;
    padding: 0.35rem 0.75rem;
    border-radius: 999px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
    font: 600 0.8rem/1 var(--screna-font);
    cursor: pointer;
  }

  .page-num {
    min-width: 34px;
    padding: 0.35rem 0.5rem;
  }

  .page-num.active {
    background: var(--screna-primary);
    border-color: var(--screna-primary);
    color: #ffffff;
  }

  .page-btn:disabled,
  .page-num:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .sk {
    height: 14px;
    border-radius: 6px;
    background: var(--screna-surface-2);
  }
  .sk-age { width: 165px; }
  .sk-code { width: 92px; }
  .sk-date { width: 95px; }
  .sk-triage { width: 135px; }
  .sk-status { width: 70px; }
  .sk-access { width: 90px; margin-left: auto; }

  .triage-filter-strip {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
  }

  .tf-pill {
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text-secondary);
    border-radius: 999px;
    padding: 0.4rem 0.9rem;
    font: 700 0.8rem/1.1 var(--screna-font);
    cursor: pointer;
    transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
  }

  .tf-pill.active {
    background: var(--screna-accent-bg);
    border-color: var(--screna-accent-border);
    color: var(--nila-gelap);
  }

  .tf-pill.active.t1 {
    background: var(--t1-latar);
    border-color: var(--t1-garis);
    color: var(--t1-teks);
  }

  .tf-pill.active.t2 {
    background: var(--t2-latar);
    border-color: var(--t2-garis);
    color: var(--t2-teks);
  }

  .tf-pill.active.t3 {
    background: var(--t3-latar);
    border-color: var(--t3-garis);
    color: var(--t3-teks);
  }

  .suspected-cell {
    font-size: 0.83rem;
    font-weight: 600;
    color: var(--screna-text);
    max-width: 210px;
  }

  .mini-flag {
    display: inline-flex;
    align-items: center;
    margin-left: 0.35rem;
    padding: 0.08rem 0.42rem;
    border-radius: 999px;
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    font-size: 0.68rem;
    font-weight: 700;
    vertical-align: middle;
  }

  .mini-flag.danger {
    background: var(--t1-latar);
    color: var(--t1-teks);
  }

  .wait-sub {
    display: block;
    margin-top: 0.12rem;
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--t2-teks);
  }

  .access-action-wrap {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    justify-content: flex-end;
  }

  .row-open-btn {
    border: 1px solid var(--screna-accent-border);
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    border-radius: 999px;
    padding: 0.28rem 0.72rem;
    font: 700 0.76rem/1 var(--screna-font);
    cursor: pointer;
  }

  .row-open-btn:hover {
    background: var(--screna-primary);
    border-color: var(--screna-primary);
    color: #ffffff;
  }
</style>
