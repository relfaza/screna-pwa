<script lang="ts">
  import { errorMessage } from '../../lib/api';
  import {
    fetchPakarSummaries,
    formatPakarDate,
    type PakarDateSort,
    type PakarStatusFilter,
    type PakarSummaryItem,
  } from '../../lib/pakarSummaries';

  type SimState = 'data' | 'loading' | 'empty';

  interface Props {
    searchQuery?: string;
    selectedId?: number | null;
    refreshKey?: number;
    onSelectSummary: (item: PakarSummaryItem) => void;
  }

  let { searchQuery = '', selectedId = null, refreshKey = 0, onSelectSummary }: Props = $props();

  const PAGE_SIZE = 3;

  let statusFilter = $state<PakarStatusFilter>('semua');
  let sort = $state<PakarDateSort>('tanggal_desc');
  let page = $state(1);
  let simState = $state<SimState>('data');

  let items = $state<PakarSummaryItem[]>([]);
  let total = $state(0);
  let totalPages = $state(1);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let expiredWarning = $state<string | null>(null);

  let lastQueryKey = '\0';
  let lastRefreshKey = 0;
  let didAutoSelect = false;
  let requestSeq = 0;

  async function loadSummaries(targetPage = page) {
    const seq = ++requestSeq;
    loading = true;
    error = null;
    try {
      const res = await fetchPakarSummaries({
        status: statusFilter,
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
      if (!didAutoSelect && selectedId === null) {
        const firstActive = res.items.find((item) => !item.isExpired);
        if (firstActive) {
          didAutoSelect = true;
          onSelectSummary(firstActive);
        }
      }
    } catch (err) {
      if (seq !== requestSeq) return;
      error = errorMessage(err);
    } finally {
      if (seq === requestSeq) loading = false;
    }
  }

  $effect(() => {
    const key = `${statusFilter}|${searchQuery.trim()}|${sort}`;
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

  const isLoadingView = $derived(simState === 'loading' || (simState === 'data' && loading));
  const isEmptyView = $derived(
    simState === 'empty' || (simState === 'data' && !loading && !error && items.length === 0)
  );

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
    simState = 'data';
    sort = 'tanggal_desc';
    page = 1;
    void loadSummaries(1);
  }

  function handleRowClick(item: PakarSummaryItem) {
    if (item.isExpired) {
      expiredWarning = 'Akses ringkasan ini telah kedaluwarsa atau dicabut oleh pasien';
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
</script>

<section class="summaries-section" aria-labelledby="summaries-heading">
  <div class="section-top">
    <div class="section-copy">
      <h2 id="summaries-heading">Ringkasan Masuk</h2>
      <p>Daftar skrining yang dibagikan untuk tinjauan klinis. Pilih baris untuk melihat detail gejala dan aturan aktif.</p>
    </div>

    <div class="section-controls">
      <label class="select-wrap">
        <span class="sr-only">Filter Status</span>
        <select aria-label="Filter Status" bind:value={statusFilter}>
          <option value="semua">Semua Status</option>
          <option value="Baru">Baru</option>
          <option value="Ditinjau">Ditinjau</option>
        </select>
      </label>

      <div class="state-toggle" role="group" aria-label="Simulasi tampilan tabel ringkasan">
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
    </div>
  </div>

  {#if expiredWarning}
    <div class="banner warn" role="alert" aria-live="assertive">
      <div class="banner-body">
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="M10 3.25L17.5 16.5H2.5L10 3.25Z"
            stroke="currentColor"
            stroke-width="1.65"
            stroke-linejoin="round"
          />
          <path d="M10 8V11.75" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
          <circle cx="10" cy="14.25" r="0.9" fill="currentColor" />
        </svg>
        <span>{expiredWarning}</span>
      </div>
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

  <div class="table-card">
    <div class="table-scroll">
      <table class="summary-table">
        <thead>
          <tr>
            <th>Usia Pasien</th>
            <th>
              <button type="button" class="sort-btn" onclick={toggleSort} aria-label="Urutkan berdasarkan tanggal">
                <span>Tanggal</span>
                <svg class="sort-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M5.5 6.25L8 3.75L10.5 6.25"
                    stroke={sort === 'tanggal_asc' ? '#0A7F9D' : '#9AA5B1'}
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                  <path
                    d="M5.5 9.75L8 12.25L10.5 9.75"
                    stroke={sort === 'tanggal_desc' ? '#0A7F9D' : '#9AA5B1'}
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </button>
            </th>
            <th>Triase</th>
            <th>Status</th>
            <th class="col-access">Sisa Hari Akses</th>
          </tr>
        </thead>

        <tbody>
          {#if isLoadingView}
            {#each [1, 2, 3] as row (row)}
              <tr class="skeleton-row" aria-hidden="true">
                <td>
                  <div class="sk sk-age"></div>
                  <div class="sk sk-sub"></div>
                </td>
                <td><div class="sk sk-date"></div></td>
                <td><div class="sk sk-triage"></div></td>
                <td><div class="sk sk-status"></div></td>
                <td class="col-access"><div class="sk sk-access"></div></td>
              </tr>
            {/each}
          {:else if isEmptyView}
            <tr>
              <td colspan="5" class="empty-cell">
                <div class="empty-state">
                  <div class="empty-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none">
                      <path
                        d="M4 7.5C4 6.12 5.12 5 6.5 5H17.5C18.88 5 20 6.12 20 7.5V16.5C20 17.88 18.88 19 17.5 19H6.5C5.12 19 4 17.88 4 16.5V7.5Z"
                        stroke="currentColor"
                        stroke-width="1.7"
                      />
                      <path d="M4.5 13H8.5L10 15.25H14L15.5 13H19.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                    </svg>
                  </div>
                  <h3>Belum ada ringkasan masuk</h3>
                  <p>
                    {#if simState === 'empty'}
                      Mode simulasi kosong aktif. Pilih <strong>Data</strong> untuk menampilkan daftar ringkasan masuk.
                    {:else if searchQuery.trim() || statusFilter !== 'semua'}
                      Tidak ditemukan ringkasan skrining yang sesuai dengan filter atau kata kunci pencarian saat ini.
                    {:else}
                      Belum ada pasien yang membagikan ringkasan skrining kepada Anda.
                    {/if}
                  </p>
                  {#if simState === 'empty' || statusFilter !== 'semua'}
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
                    <span class="age-value">{item.usiaTahun} tahun</span>
                    <span class="age-sub">{item.keluhanUtama}</span>
                  </div>
                </td>

                <td class="date-cell">{formatPakarDate(item.tanggal)}</td>

                <td>
                  {#if item.kodeTriase === 'T1'}
                    <span class="triage-badge t1">
                      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                        <path d="M8 2.25L14 13H2L8 2.25Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
                        <path d="M8 6.25V9.25" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                        <circle cx="8" cy="11.2" r="0.75" fill="currentColor" />
                      </svg>
                      T1 &bull; Gawat Darurat
                    </span>
                  {:else if item.kodeTriase === 'T2'}
                    <span class="triage-badge t2">
                      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                        <circle cx="8" cy="8" r="5.75" stroke="currentColor" stroke-width="1.5" />
                        <path d="M8 5V8.25L10.2 9.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                      </svg>
                      T2 &bull; Perlu Konsultasi Dokter
                    </span>
                  {:else}
                    <span class="triage-badge t3">
                      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                        <circle cx="8" cy="8" r="5.75" stroke="currentColor" stroke-width="1.5" />
                        <path
                          d="M5.5 8.15L7.2 9.85L10.75 6.3"
                          stroke="currentColor"
                          stroke-width="1.55"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        />
                      </svg>
                      T3 &bull; Perawatan Mandiri &amp; Pemantauan
                    </span>
                  {/if}
                </td>

                <td>
                  <span class="status-badge" class:baru={item.status === 'Baru'} class:ditinjau={item.status === 'Ditinjau'}>
                    {item.status}
                  </span>
                </td>

                <td class="col-access">
                  {#if item.isExpired}
                    <span class="access-expired">
                      {item.alasanKedaluwarsa === 'revoked' ? 'Dicabut pasien' : 'Kedaluwarsa'} (0 hari tersisa)
                    </span>
                  {:else}
                    <span class="access-active">{item.sisaHariAkses} hari tersisa</span>
                  {/if}
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>

    <div class="table-footer">
      <span class="table-count">
        {#if isLoadingView}
          Memuat daftar ringkasan...
        {:else if isEmptyView}
          Menampilkan 0 dari 0 ringkasan
        {:else}
          Menampilkan {rangeStart}–{rangeEnd} dari {total} ringkasan
        {/if}
      </span>

      <nav class="pagination" aria-label="Paginasi ringkasan masuk">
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
  .summaries-section {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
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
    max-width: 68ch;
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
    min-width: 148px;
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
  }

  .state-toggle button:hover {
    color: #0f172a;
  }

  .state-toggle button.active {
    background: #ffffff;
    color: #0a7f9d;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.1);
  }

  .banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.85rem 1.05rem;
    border-radius: 11px;
    font-size: 0.88rem;
    font-weight: 600;
  }

  .banner.warn {
    background: #fff4e0;
    border: 1px solid #f5d38c;
    color: #8a5300;
  }

  .banner.danger {
    background: #fef2f2;
    border: 1px solid #f5c6cb;
    color: #c62828;
  }

  .banner-body {
    display: flex;
    align-items: center;
    gap: 0.55rem;
  }

  .banner-body svg {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
  }

  .banner-close {
    border: none;
    background: none;
    color: inherit;
    font-size: 1.25rem;
    line-height: 1;
    cursor: pointer;
    padding: 0 0.25rem;
  }

  .retry-btn {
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

  .summary-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.88rem;
  }

  .summary-table thead th {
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

  .summary-table tbody td {
    padding: 0.95rem 1.15rem;
    border-bottom: 1px solid #eef2f6;
    vertical-align: middle;
    color: #0f172a;
  }

  .summary-table tbody tr:last-child td {
    border-bottom: none;
  }

  .clickable-row {
    cursor: pointer;
    transition: background-color 0.14s ease;
  }

  .clickable-row:hover td {
    background: #f0fafc;
  }

  .clickable-row.selected td {
    background: #e6f5f9;
  }

  .clickable-row.selected td:first-child {
    box-shadow: inset 4px 0 0 #0a7f9d;
  }

  .clickable-row.expired td {
    background: #fafbfc;
    color: #7b8794;
  }

  .clickable-row.expired:hover td {
    background: #fff9ee;
  }

  .clickable-row:focus-visible {
    outline: 2px solid #0a7f9d;
    outline-offset: -2px;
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

  .sort-btn:hover {
    color: #0a7f9d;
  }

  .sort-icon {
    width: 15px;
    height: 15px;
  }

  .age-cell {
    display: flex;
    flex-direction: column;
    gap: 0.16rem;
    min-width: 195px;
  }

  .age-value {
    font-weight: 700;
    color: #0f172a;
  }

  .age-sub {
    font-size: 0.8rem;
    color: #475569;
    max-width: 34ch;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .date-cell {
    white-space: nowrap;
    color: #52606d;
    font-variant-numeric: tabular-nums;
  }

  .triage-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.38rem;
    padding: 0.26rem 0.68rem;
    border-radius: 999px;
    font-size: 0.77rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .triage-badge svg {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
  }

  .triage-badge.t1 {
    background: #fef2f2;
    color: #c62828;
    border: 1px solid #f5c6cb;
  }

  .triage-badge.t2 {
    background: #fff4e0;
    color: #9a5b00;
    border: 1px solid #f7d794;
  }

  .triage-badge.t3 {
    background: #e8f5e9;
    color: #2e7d32;
    border: 1px solid #c8e6c9;
  }

  .status-badge {
    display: inline-flex;
    align-items: center;
    padding: 0.22rem 0.64rem;
    border-radius: 999px;
    font-size: 0.76rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .status-badge.baru {
    background: #ebf5ff;
    color: #1d4ed8;
    border: 1px solid #bfdbfe;
  }

  .status-badge.ditinjau {
    background: #e8f5e9;
    color: #2e7d32;
    border: 1px solid #c8e6c9;
  }

  .access-active {
    font-size: 0.83rem;
    font-weight: 600;
    color: #0a7f9d;
    font-variant-numeric: tabular-nums;
  }

  .access-expired {
    display: inline-flex;
    align-items: center;
    padding: 0.2rem 0.58rem;
    border-radius: 999px;
    background: #fef2f2;
    color: #c62828;
    font-size: 0.75rem;
    font-weight: 700;
  }

  .empty-cell {
    padding: 2.5rem 1.5rem !important;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 0.48rem;
  }

  .empty-icon {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: #f1f5f9;
    color: #475569;
    display: grid;
    place-items: center;
  }

  .empty-icon svg {
    width: 22px;
    height: 22px;
  }

  .empty-state h3 {
    margin: 0;
    font-size: 1rem;
    color: #0f172a;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .empty-state p {
    margin: 0;
    font-size: 0.86rem;
    color: #475569;
    max-width: 46ch;
  }

  .reset-btn {
    margin-top: 0.45rem;
    border: 1.5px solid #c2e4ed;
    background: #ffffff;
    color: #0a7f9d;
    border-radius: 8px;
    padding: 0.46rem 0.92rem;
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
    animation: pk-shimmer 1.3s ease infinite;
  }

  .sk-age {
    width: 90px;
    height: 14px;
    margin-bottom: 6px;
  }

  .sk-sub {
    width: 185px;
    height: 11px;
  }

  .sk-date {
    width: 92px;
    height: 14px;
  }

  .sk-triage {
    width: 195px;
    height: 24px;
    border-radius: 999px;
  }

  .sk-status {
    width: 68px;
    height: 24px;
    border-radius: 999px;
  }

  .sk-access {
    width: 110px;
    height: 14px;
    margin-left: auto;
  }

  @keyframes pk-shimmer {
    from {
      background-position: 200% 0;
    }
    to {
      background-position: -200% 0;
    }
  }
</style>
