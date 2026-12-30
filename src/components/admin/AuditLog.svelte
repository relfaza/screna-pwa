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

  interface Props {
    searchQuery?: string;
    refreshKey?: number;
  }

  let { searchQuery = '', refreshKey = 0 }: Props = $props();

  const PAGE_SIZE = 10;

  const FILTER_CHIPS: Array<{ id: AuditActivityFilter; label: string }> = [
    { id: 'semua', label: 'Semua' },
    { id: 'autentikasi', label: 'Autentikasi' },
    { id: 'verifikasi_str', label: 'Verifikasi STR' },
    { id: 'manajemen_akun', label: 'Manajemen Akun' },
    { id: 'uji_regresi', label: 'Uji Keamanan' },
    { id: 'publikasi_versi', label: 'Publikasi & Draf' },
  ];

  let activityFilter = $state<AuditActivityFilter>('semua');
  let sort = $state<AuditTimeSort>('waktu_desc');
  let page = $state(1);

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

  const isEmptyView = $derived(!loading && !error && items.length === 0);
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
      <h2 id="audit-heading">Log Audit &amp; Keamanan</h2>
      <p>Rekam jejak seluruh perubahan akun, verifikasi STR dokter, pengujian keamanan, dan rilis konten ke aplikasi Android.</p>
    </div>

    <button type="button" class="export-btn" disabled={exporting || loading} onclick={handleExportCsv}>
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

  <div class="chip-row" role="tablist" aria-label="Filter kategori log audit">
    {#each FILTER_CHIPS as chip (chip.id)}
      <button
        type="button"
        role="tab"
        class="filter-chip"
        class:active={activityFilter === chip.id}
        aria-selected={activityFilter === chip.id}
        onclick={() => (activityFilter = chip.id)}
      >
        {chip.label}
      </button>
    {/each}
  </div>

  {#if notice}
    <div class="toast success" role="status" aria-live="polite">
      <span>{notice}</span>
      <button type="button" class="toast-close" aria-label="Tutup notifikasi" onclick={() => (notice = null)}>
        &times;
      </button>
    </div>
  {/if}

  {#if error}
    <div class="toast danger" role="alert">
      <span>{error}</span>
      <button type="button" class="retry-link" onclick={() => loadAuditLogs(page)}>Muat ulang</button>
    </div>
  {/if}

  <div class="glass-table-card">
    <div class="table-scroll">
      <table class="audit-table">
        <thead>
          <tr>
            <th>Pelaku</th>
            <th>Aktivitas</th>
            <th>Objek &amp; Keterangan</th>
            <th class="col-time">
              <button type="button" class="sort-btn" onclick={toggleSort} aria-label="Urutkan berdasarkan waktu">
                <span>Waktu</span>
                <svg class="sort-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M5.5 6.25L8 3.75L10.5 6.25"
                    stroke={sort === 'waktu_asc' ? 'var(--screna-primary)' : 'currentColor'}
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                  <path
                    d="M5.5 9.75L8 12.25L10.5 9.75"
                    stroke={sort === 'waktu_desc' ? 'var(--screna-primary)' : 'currentColor'}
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
          {#if loading}
            {#each [1, 2, 3, 4, 5] as row (row)}
              <tr aria-hidden="true">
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
                  <h3>Tidak ada entri log audit</h3>
                  <p>
                    {#if searchQuery.trim() || activityFilter !== 'semua'}
                      Tidak ditemukan aktivitas yang sesuai dengan filter atau kata kunci pencarian saat ini.
                    {:else}
                      Belum ada catatan aktivitas sistem yang terekam.
                    {/if}
                  </p>
                  {#if activityFilter !== 'semua'}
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
                <td class="entity-cell">
                  <div class="entity-wrap">
                    <strong>{item.entitas}</strong>
                    {#if item.detail}
                      <span>{item.detail}</span>
                    {/if}
                  </div>
                </td>
                <td class="time-cell">{formatAuditWibTime(item.waktu)}</td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>

    <div class="table-footer">
      <span class="table-count">
        {#if loading}
          Memuat catatan log audit...
        {:else if isEmptyView}
          Menampilkan 0 dari 0 entri
        {:else}
          Menampilkan {rangeStart} - {rangeEnd} dari {total} entri
        {/if}
      </span>

      <nav class="pagination" aria-label="Paginasi log audit">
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
  .audit-section {
    display: flex;
    flex-direction: column;
    gap: 1.05rem;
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
    font-size: 1.25rem;
    font-weight: 800;
    color: var(--screna-text);
    letter-spacing: -0.025em;
  }

  .section-copy p {
    margin: 0;
    font-size: 0.85rem;
    color: var(--screna-text-secondary);
  }

  .chip-row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
  }

  .filter-chip {
    min-height: 36px;
    padding: 0.4rem 0.92rem;
    border-radius: 999px;
    border: 1px solid var(--screna-glass-border);
    background: var(--screna-glass-strong);
    color: var(--screna-text-secondary);
    font: 600 0.8rem/1 var(--screna-font);
    cursor: pointer;
    transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
  }

  .filter-chip:active {
    transform: scale(0.97);
  }

  .filter-chip.active {
    background: var(--screna-accent-bg);
    border-color: var(--screna-accent-border);
    color: var(--nila-gelap);
    font-weight: 700;
  }

  .export-btn {
    min-height: 40px;
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.48rem 1.05rem;
    border-radius: 999px;
    border: 1px solid var(--screna-accent-border);
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    font: 700 0.83rem/1 var(--screna-font);
    cursor: pointer;
    transition: opacity 0.15s ease, transform 0.12s ease;
  }

  .export-btn:active:not(:disabled) {
    transform: scale(0.97);
  }

  .export-btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .export-btn svg {
    width: 17px;
    height: 17px;
  }

  .toast {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.82rem 1.05rem;
    border-radius: 16px;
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

  .retry-link {
    border: 1px solid currentColor;
    background: var(--screna-surface);
    color: inherit;
    border-radius: 999px;
    padding: 0.35rem 0.8rem;
    font: 600 0.8rem var(--screna-font);
    cursor: pointer;
  }

  .glass-table-card {
    background: var(--screna-glass-card);
    backdrop-filter: saturate(1.8) blur(18px);
    -webkit-backdrop-filter: saturate(1.8) blur(18px);
    border: 1px solid var(--screna-glass-border);
    box-shadow: var(--screna-glass-specular), var(--screna-shadow-sm);
    border-radius: 22px;
    overflow: hidden;
  }

  .table-scroll {
    overflow-x: auto;
  }

  .audit-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.86rem;
  }

  .audit-table thead th {
    background: var(--screna-surface-2);
    color: var(--screna-text-secondary);
    font-size: 0.72rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    padding: 0.85rem 1.15rem;
    border-bottom: 1px solid var(--screna-border);
    white-space: nowrap;
  }

  .audit-table tbody td {
    padding: 0.9rem 1.15rem;
    border-bottom: 1px solid var(--garis-lembut);
    vertical-align: top;
    color: var(--screna-text);
  }

  .audit-table tbody tr:last-child td {
    border-bottom: none;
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

  .sort-icon {
    width: 15px;
    height: 15px;
  }

  .actor-cell {
    font-weight: 700;
    min-width: 165px;
  }

  .entity-cell {
    min-width: 240px;
    max-width: 440px;
  }

  .entity-wrap {
    display: flex;
    flex-direction: column;
    gap: 0.16rem;
  }

  .entity-wrap strong {
    font-size: 0.84rem;
    color: var(--screna-text);
  }

  .entity-wrap span {
    font-size: 0.76rem;
    color: var(--screna-text-secondary);
    line-height: 1.4;
  }

  .time-cell {
    text-align: right;
    white-space: nowrap;
    color: var(--screna-text-secondary);
    font-variant-numeric: tabular-nums;
    font-size: 0.81rem;
  }

  .action-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.24rem 0.68rem;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 700;
    white-space: nowrap;
    background: var(--screna-surface-2);
    color: var(--screna-text);
  }

  .action-pill.verifikasi_str {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .action-pill.manajemen_akun {
    background: var(--t1-latar);
    color: var(--t1-teks);
  }

  .action-pill.uji_regresi {
    background: var(--t2-latar);
    color: var(--t2-teks);
  }

  .action-pill.publikasi_versi {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .empty-cell {
    padding: 2.5rem 1.5rem !important;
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
  }

  .reset-btn {
    margin-top: 0.4rem;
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
    border-top: 1px solid var(--garis-lembut);
    background: var(--screna-surface-2);
  }

  .table-count {
    font-size: 0.81rem;
    color: var(--screna-text-secondary);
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

  .sk-actor { width: 130px; }
  .sk-action { width: 120px; }
  .sk-entity { width: 200px; }
  .sk-time { width: 110px; margin-left: auto; }
</style>
