<script lang="ts">
  import { errorMessage } from '../../lib/api';
  import {
    exportAdminAuditCsv,
    fetchAdminAuditLogs,
    formatAuditWibTime,
    type AdminAuditLogItem,
    type AuditActivityFilter,
    type AuditTimeSort,
  } from '../../lib/adminAuditLog';

  type SimState = 'data' | 'loading' | 'empty';

  interface Props {
    searchQuery?: string;
    refreshKey?: number;
  }

  let { searchQuery = '', refreshKey = 0 }: Props = $props();

  const PAGE_SIZE = 5;

  let activityFilter = $state<AuditActivityFilter>('semua');
  let sort = $state<AuditTimeSort>('waktu_desc');
  let page = $state(1);
  let simState = $state<SimState>('data');

  let items = $state<AdminAuditLogItem[]>([]);
  let total = $state(0);
  let totalPages = $state(1);
  let loading = $state(true);
  let exporting = $state(false);
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);

  let lastQueryKey = '\0';
  let requestSeq = 0;

  async function loadAuditLogs(targetPage = page) {
    const seq = ++requestSeq;
    loading = true;
    error = null;
    try {
      const res = await fetchAdminAuditLogs({
        kategori: activityFilter,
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
    } catch (err) {
      if (seq !== requestSeq) return;
      error = errorMessage(err);
    } finally {
      if (seq === requestSeq) loading = false;
    }
  }

  $effect(() => {
    const key = `${activityFilter}|${searchQuery.trim()}|${sort}|${refreshKey}`;
    if (key !== lastQueryKey) {
      lastQueryKey = key;
      page = 1;
      void loadAuditLogs(1);
    }
  });

  const isLoadingView = $derived(simState === 'loading' || (simState === 'data' && loading));
  const isEmptyView = $derived(
    simState === 'empty' || (simState === 'data' && !loading && !error && items.length === 0)
  );

  const rangeStart = $derived(isEmptyView || total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1);
  const rangeEnd = $derived(isEmptyView || total === 0 ? 0 : Math.min(page * PAGE_SIZE, total));
  const pageNumbers = $derived(Array.from({ length: totalPages }, (_, i) => i + 1));

  function toggleSort() {
    sort = sort === 'waktu_desc' ? 'waktu_asc' : 'waktu_desc';
  }

  function goToPage(nextPage: number) {
    if (nextPage < 1 || nextPage > totalPages || nextPage === page) return;
    page = nextPage;
    void loadAuditLogs(nextPage);
  }

  function resetFilters() {
    activityFilter = 'semua';
    simState = 'data';
    sort = 'waktu_desc';
    page = 1;
    void loadAuditLogs(1);
  }

  async function handleExportCsv() {
    if (exporting) return;
    exporting = true;
    error = null;
    notice = null;
    try {
      const filename = await exportAdminAuditCsv({
        kategori: activityFilter,
        q: searchQuery,
        sort,
      });
      notice = `Log audit berhasil diekspor ke ${filename}.`;
    } catch (err) {
      error = errorMessage(err);
    } finally {
      exporting = false;
    }
  }
</script>

<section class="audit-section" aria-labelledby="audit-heading">
  <div class="section-top">
    <div class="section-copy">
      <h2 id="audit-heading">Log Audit</h2>
      <p>Catatan aktivitas administratif dan perubahan versi basis pengetahuan.</p>
    </div>

    <div class="section-controls">
      <label class="select-wrap">
        <span class="sr-only">Filter Aktivitas</span>
        <select aria-label="Filter Aktivitas" bind:value={activityFilter}>
          <option value="semua">Semua Aktivitas</option>
          <option value="autentikasi">Autentikasi</option>
          <option value="verifikasi_str">Verifikasi STR</option>
          <option value="manajemen_akun">Manajemen Akun</option>
          <option value="uji_regresi">Uji Regresi</option>
          <option value="publikasi_versi">Publikasi Versi</option>
        </select>
      </label>

      <div class="state-toggle" role="group" aria-label="Simulasi tampilan tabel log audit">
        <button
          type="button"
          class:active={simState === 'data'}
          aria-pressed={simState === 'data'}
          onclick={() => (simState = 'data')}
        >
          Data
        </button>
        <button
          type="button"
          class:active={simState === 'loading'}
          aria-pressed={simState === 'loading'}
          onclick={() => (simState = 'loading')}
        >
          Muat
        </button>
        <button
          type="button"
          class:active={simState === 'empty'}
          aria-pressed={simState === 'empty'}
          onclick={() => (simState = 'empty')}
        >
          Kosong
        </button>
      </div>

      <button
        type="button"
        class="export-btn"
        disabled={exporting || isLoadingView}
        onclick={handleExportCsv}
      >
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="M10 3.25V12.25M10 12.25L6.5 8.75M10 12.25L13.5 8.75"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <path
            d="M3.75 13.75V15.5C3.75 16.19 4.31 16.75 5 16.75H15C15.69 16.75 16.25 16.19 16.25 15.5V13.75"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
          />
        </svg>
        <span>{exporting ? 'Mengekspor...' : 'Ekspor CSV'}</span>
      </button>
    </div>
  </div>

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
      <button type="button" class="retry-link" onclick={() => loadAuditLogs(page)}>Muat ulang</button>
    </div>
  {/if}

  <div class="table-card">
    <div class="table-scroll">
      <table class="audit-table">
        <thead>
          <tr>
            <th>Pelaku</th>
            <th>Aksi</th>
            <th>Entitas</th>
            <th class="col-time">
              <button type="button" class="sort-btn" onclick={toggleSort} aria-label="Urutkan berdasarkan waktu">
                <span>Waktu</span>
                <svg class="sort-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M5.5 6.25L8 3.75L10.5 6.25"
                    stroke={sort === 'waktu_asc' ? '#0A7F9D' : '#9AA5B1'}
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                  <path
                    d="M5.5 9.75L8 12.25L10.5 9.75"
                    stroke={sort === 'waktu_desc' ? '#0A7F9D' : '#9AA5B1'}
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </button>
            </th>
          </tr>
        </thead>

        <tbody>
          {#if isLoadingView}
            {#each [1, 2, 3] as row (row)}
              <tr class="skeleton-row" aria-hidden="true">
                <td><div class="sk sk-actor"></div></td>
                <td><div class="sk sk-action"></div></td>
                <td><div class="sk sk-entity"></div></td>
                <td class="col-time"><div class="sk sk-time"></div></td>
              </tr>
            {/each}
          {:else if isEmptyView}
            <tr>
              <td colspan="4" class="empty-cell">
                <div class="empty-state">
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
                  <h3>Tidak ada entri log audit</h3>
                  <p>
                    {#if simState === 'empty'}
                      Mode simulasi kosong aktif. Pilih <strong>Data</strong> untuk kembali menampilkan catatan log audit.
                    {:else if searchQuery.trim() || activityFilter !== 'semua'}
                      Tidak ditemukan aktivitas yang sesuai dengan filter atau kata kunci pencarian saat ini.
                    {:else}
                      Belum ada catatan aktivitas sistem yang terekam.
                    {/if}
                  </p>
                  {#if simState === 'empty' || activityFilter !== 'semua'}
                    <button type="button" class="reset-btn" onclick={resetFilters}>Tampilkan semua aktivitas</button>
                  {/if}
                </div>
              </td>
            </tr>
          {:else}
            {#each items as item (item.id)}
              <tr>
                <td class="actor-cell">{item.pelaku}</td>
                <td>
                  <span class={`action-pill ${item.kategori}`}>{item.aksi}</span>
                </td>
                <td class="entity-cell">{item.entitas}</td>
                <td class="time-cell">{formatAuditWibTime(item.waktu)}</td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>

    <div class="table-footer">
      <span class="table-count">
        {#if isLoadingView}
          Memuat catatan log audit...
        {:else if isEmptyView}
          Menampilkan 0 dari 0 entri
        {:else}
          Menampilkan {rangeStart}–{rangeEnd} dari {total} entri
        {/if}
      </span>

      <nav class="pagination" aria-label="Paginasi log audit">
        <button
          type="button"
          class="page-btn"
          disabled={isLoadingView || isEmptyView || page <= 1}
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
            disabled={isLoadingView || isEmptyView}
            onclick={() => goToPage(p)}
          >
            {p}
          </button>
        {/each}

        <button
          type="button"
          class="page-btn"
          disabled={isLoadingView || isEmptyView || page >= totalPages}
          onclick={() => goToPage(page + 1)}
        >
          Berikutnya
        </button>
      </nav>
    </div>
  </div>
</section>

<style>
  .audit-section {
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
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
    margin: 0 0 0.25rem;
    font-size: 1.15rem;
    font-weight: 700;
    color: #0f172a;
    letter-spacing: -0.01em;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .section-copy p {
    margin: 0;
    font-size: 0.88rem;
    color: #475569;
  }

  .section-controls {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    flex-wrap: wrap;
  }

  .select-wrap select {
    min-height: 38px;
    height: 38px;
    padding: 0.35rem 2rem 0.35rem 0.85rem;
    border: 1px solid #dce7ec;
    border-radius: 9px;
    background: #ffffff;
    color: #0f172a;
    font: 600 0.84rem/1.2 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    width: auto;
    min-width: 165px;
    cursor: pointer;
  }

  .select-wrap select:focus {
    outline: none;
    border-color: #0a7f9d;
    box-shadow: 0 0 0 3px rgba(10, 127, 157, 0.14);
  }

  .state-toggle {
    display: inline-flex;
    align-items: center;
    background: #eef2f6;
    border: 1px solid #dce7ec;
    border-radius: 9px;
    padding: 3px;
    gap: 2px;
  }

  .state-toggle button {
    border: none;
    background: transparent;
    color: #52606d;
    border-radius: 7px;
    padding: 0.36rem 0.7rem;
    font: 600 0.8rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
    transition:
      background-color 0.15s ease,
      color 0.15s ease;
  }

  .state-toggle button:hover {
    color: #0f172a;
  }

  .state-toggle button.active {
    background: #ffffff;
    color: #0a7f9d;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.1);
  }

  .export-btn {
    min-height: 38px;
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.45rem 0.9rem;
    border-radius: 9px;
    border: 1.5px solid #0a7f9d;
    background: #ffffff;
    color: #0a7f9d;
    font: 600 0.84rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
    transition: background-color 0.15s ease;
    white-space: nowrap;
  }

  .export-btn:hover:not(:disabled) {
    background: #e6f5f9;
  }

  .export-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .export-btn svg {
    width: 17px;
    height: 17px;
    flex-shrink: 0;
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
    background: #fef2f2;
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

  .table-card {
    background: #ffffff;
    border: 1px solid #e2ecf0;
    border-radius: 14px;
    overflow: hidden;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.03);
  }

  .table-scroll {
    overflow-x: auto;
  }

  .audit-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.88rem;
  }

  .audit-table thead th {
    background: #f8fafc;
    color: #52606d;
    font-size: 0.78rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    padding: 0.85rem 1.15rem;
    border-bottom: 1px solid #e2ecf0;
    white-space: nowrap;
  }

  .audit-table tbody td {
    padding: 0.95rem 1.15rem;
    border-bottom: 1px solid #eef2f6;
    vertical-align: middle;
    color: #0f172a;
  }

  .audit-table tbody tr:last-child td {
    border-bottom: none;
  }

  .audit-table tbody tr:hover td {
    background: #f0fafc;
  }

  .col-time {
    text-align: right;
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

  .sort-btn:hover {
    color: #0a7f9d;
  }

  .sort-icon {
    width: 15px;
    height: 15px;
  }

  .actor-cell {
    font-weight: 700;
    color: #0f172a;
    min-width: 185px;
  }

  .entity-cell {
    color: #334e68;
    min-width: 190px;
  }

  .time-cell {
    text-align: right;
    white-space: nowrap;
    color: #475569;
    font-variant-numeric: tabular-nums;
    font-size: 0.84rem;
  }

  .action-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.24rem 0.65rem;
    border-radius: 999px;
    font-size: 0.78rem;
    font-weight: 600;
    white-space: nowrap;
    background: #f1f5f9;
    color: #334e68;
  }

  .action-pill.autentikasi {
    background: #eef2f6;
    color: #334e68;
  }

  .action-pill.verifikasi_str {
    background: #e6f5f9;
    color: #0a7f9d;
  }

  .action-pill.manajemen_akun {
    background: #fef2f2;
    color: #c62828;
  }

  .action-pill.uji_regresi {
    background: #fff4e0;
    color: #9a5b00;
  }

  .action-pill.publikasi_versi {
    background: #e8f5e9;
    color: #2e7d32;
  }

  .empty-cell {
    padding: 2.75rem 1.5rem !important;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 0.5rem;
  }

  .empty-icon {
    width: 46px;
    height: 46px;
    border-radius: 12px;
    background: #f1f5f9;
    color: #475569;
    display: grid;
    place-items: center;
    margin-bottom: 0.25rem;
  }

  .empty-icon svg {
    width: 22px;
    height: 22px;
  }

  .empty-state h3 {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
    color: #0f172a;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .empty-state p {
    margin: 0;
    font-size: 0.86rem;
    color: #475569;
    max-width: 44ch;
  }

  .reset-btn {
    margin-top: 0.5rem;
    border: 1.5px solid #c2e4ed;
    background: #ffffff;
    color: #0a7f9d;
    border-radius: 8px;
    padding: 0.48rem 0.95rem;
    font: 600 0.82rem var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
  }

  .reset-btn:hover {
    background: #e6f5f9;
    border-color: #0a7f9d;
  }

  .table-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1rem;
    flex-wrap: wrap;
    padding: 0.85rem 1.15rem;
    border-top: 1px solid #eef2f6;
    background: #f0fafc;
  }

  .table-count {
    font-size: 0.82rem;
    color: #475569;
    font-weight: 500;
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
    border-radius: 8px;
    border: 1px solid #dce7ec;
    background: #ffffff;
    color: #334e68;
    font: 600 0.8rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
    transition:
      background-color 0.15s ease,
      border-color 0.15s ease,
      color 0.15s ease;
  }

  .page-num {
    min-width: 34px;
    padding: 0.35rem 0.5rem;
  }

  .page-btn:hover:not(:disabled),
  .page-num:hover:not(:disabled) {
    background: #e6f5f9;
    border-color: #0a7f9d;
    color: #0a7f9d;
  }

  .page-num.active {
    background: #0a7f9d;
    border-color: #0a7f9d;
    color: #ffffff;
  }

  .page-btn:disabled,
  .page-num:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  /* Skeleton */
  .skeleton-row td {
    pointer-events: none;
  }

  .sk {
    border-radius: 7px;
    background: linear-gradient(90deg, #edf1f5 25%, #f6f8fa 50%, #edf1f5 75%);
    background-size: 200% 100%;
    animation: aud-shimmer 1.3s ease infinite;
  }

  .sk-actor {
    width: 160px;
    height: 14px;
  }

  .sk-action {
    width: 145px;
    height: 24px;
    border-radius: 999px;
  }

  .sk-entity {
    width: 200px;
    height: 14px;
  }

  .sk-time {
    width: 135px;
    height: 14px;
    margin-left: auto;
  }

  @keyframes aud-shimmer {
    from {
      background-position: 200% 0;
    }
    to {
      background-position: -200% 0;
    }
  }
</style>
