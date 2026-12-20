<script lang="ts">
  import { errorMessage } from '../../lib/api';
  import {
    activateStaffAccount,
    approveStaffStr,
    deactivateStaffAccount,
    deleteStaffAccount,
    fetchAdminStaff,
    rejectStaffStr,
    type AdminStaffItem,
    type StaffSort,
  } from '../../lib/adminUsers';

  type SimState = 'data' | 'loading' | 'empty';
  type ConfirmModalState =
    | { kind: 'reject'; user: AdminStaffItem }
    | { kind: 'deactivate'; user: AdminStaffItem }
    | { kind: 'activate'; user: AdminStaffItem }
    | { kind: 'delete'; user: AdminStaffItem }
    | null;

  interface Props {
    searchQuery?: string;
    onDataChanged?: () => void;
  }

  let { searchQuery = '', onDataChanged }: Props = $props();

  const PAGE_SIZE = 5;

  let sort = $state<StaffSort>('nama_asc');
  let page = $state(1);
  let simState = $state<SimState>('data');

  let items = $state<AdminStaffItem[]>([]);
  let total = $state(0);
  let totalPages = $state(1);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);

  let busyUserId = $state<number | null>(null);
  let confirmModal = $state<ConfirmModalState>(null);
  let modalReason = $state('');
  let modalBusy = $state(false);

  let lastQueryKey = '';
  let requestSeq = 0;

  async function loadStaff(targetPage = page) {
    const seq = ++requestSeq;
    loading = true;
    error = null;
    try {
      const res = await fetchAdminStaff({
        peran: 'semua',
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
    const key = `${searchQuery.trim()}|${sort}`;
    if (key !== lastQueryKey) {
      lastQueryKey = key;
      page = 1;
      void loadStaff(1);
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
    sort = sort === 'nama_asc' ? 'nama_desc' : 'nama_asc';
  }

  function goToPage(nextPage: number) {
    if (nextPage < 1 || nextPage > totalPages || nextPage === page) return;
    page = nextPage;
    void loadStaff(nextPage);
  }

  function resetFilters() {
    simState = 'data';
    sort = 'nama_asc';
    page = 1;
    void loadStaff(1);
  }

  async function handleApprove(user: AdminStaffItem) {
    if (busyUserId !== null) return;
    busyUserId = user.id;
    error = null;
    notice = null;
    try {
      const res = await approveStaffStr(user.id, user.nama);
      notice = res.message;
      await loadStaff(page);
      onDataChanged?.();
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busyUserId = null;
    }
  }

  function openConfirm(kind: 'reject' | 'deactivate' | 'activate' | 'delete', user: AdminStaffItem) {
    modalReason = '';
    confirmModal = { kind, user };
  }

  function closeConfirm() {
    if (modalBusy) return;
    confirmModal = null;
    modalReason = '';
  }

  async function submitConfirm() {
    if (!confirmModal || modalBusy) return;
    modalBusy = true;
    error = null;
    notice = null;
    const { kind, user } = confirmModal;
    try {
      const res =
        kind === 'reject'
          ? await rejectStaffStr(user.id, user.nama, modalReason)
          : kind === 'deactivate'
            ? await deactivateStaffAccount(user.id, user.nama, modalReason)
            : kind === 'activate'
              ? await activateStaffAccount(user.id, user.nama)
              : await deleteStaffAccount(user.id);
      notice = res.message;
      confirmModal = null;
      modalReason = '';
      await loadStaff(page);
      onDataChanged?.();
    } catch (err) {
      error = errorMessage(err);
    } finally {
      modalBusy = false;
    }
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && confirmModal && !modalBusy) {
      closeConfirm();
    }
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<section class="users-section" aria-labelledby="users-heading">
  <div class="section-top">
    <div class="section-copy">
      <h2 id="users-heading">Manajemen Pengguna</h2>
      <p>Verifikasi nomor STR dokter Pakar dan kelola status akses staf.</p>
    </div>

    <div class="section-controls">
      <div class="state-toggle" role="group" aria-label="Simulasi tampilan tabel">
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

  {#if notice}
    <div class="toast success" role="status" aria-live="polite">
      <div class="toast-body">
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="10" r="8.25" stroke="currentColor" stroke-width="1.6" />
          <path d="M6.75 10.25L9 12.5L13.5 7.75" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span>{notice}</span>
      </div>
      <button type="button" class="toast-close" onclick={() => (notice = null)} aria-label="Tutup notifikasi">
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
      <button type="button" class="retry-link" onclick={() => loadStaff(page)}>Muat ulang</button>
    </div>
  {/if}

  <div class="table-card">
    <div class="table-scroll">
      <table class="staff-table">
        <thead>
          <tr>
            <th>
              <button type="button" class="sort-btn" onclick={toggleSort} aria-label="Urutkan berdasarkan nama">
                <span>Nama &amp; Email</span>
                <svg class="sort-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M5.5 6.25L8 3.75L10.5 6.25"
                    stroke={sort === 'nama_asc' ? '#0E7C7B' : '#9AA5B1'}
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                  <path
                    d="M5.5 9.75L8 12.25L10.5 9.75"
                    stroke={sort === 'nama_desc' ? '#0E7C7B' : '#9AA5B1'}
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </button>
            </th>
            <th>Peran</th>
            <th>Status Verifikasi &amp; Nomor STR</th>
            <th>Status Akun</th>
            <th class="col-actions">Aksi</th>
          </tr>
        </thead>

        <tbody>
          {#if isLoadingView}
            {#each [1, 2, 3] as row (row)}
              <tr class="skeleton-row" aria-hidden="true">
                <td>
                  <div class="sk sk-name"></div>
                  <div class="sk sk-email"></div>
                </td>
                <td><div class="sk sk-pill"></div></td>
                <td>
                  <div class="sk sk-str"></div>
                  <div class="sk sk-badge"></div>
                </td>
                <td><div class="sk sk-pill sm"></div></td>
                <td><div class="sk sk-action"></div></td>
              </tr>
            {/each}
          {:else if isEmptyView}
            <tr>
              <td colspan="5" class="empty-cell">
                <div class="empty-state">
                  <div class="empty-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none">
                      <circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="1.7" />
                      <path d="M16 16L20 20" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                    </svg>
                  </div>
                  <h3>Tidak ada data staf</h3>
                  <p>
                    {#if simState === 'empty'}
                      Mode simulasi kosong aktif. Pilih <strong>Data</strong> untuk kembali menampilkan daftar staf.
                    {:else if searchQuery.trim()}
                      Tidak ditemukan staf yang cocok dengan kata kunci pencarian saat ini.
                    {:else}
                      Belum ada data akun Pakar atau Admin yang terdaftar di sistem Screna.
                    {/if}
                  </p>
                  {#if simState === 'empty'}
                    <button type="button" class="reset-btn" onclick={resetFilters}>Tampilkan semua staf</button>
                  {/if}
                </div>
              </td>
            </tr>
          {:else}
            {#each items as item (item.id)}
              <tr>
                <td>
                  <div class="user-cell">
                    <span class="user-name">{item.nama}</span>
                    <span class="user-email">{item.email}</span>
                  </div>
                </td>

                <td>
                  {#if item.peran === 'dokter'}
                    <span class="role-badge pakar">
                      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                        <path
                          d="M5.5 2.75V6.25C5.5 7.63 6.62 8.75 8 8.75C9.38 8.75 10.5 7.63 10.5 6.25V2.75M8 8.75V10.75C8 12.13 9.12 13.25 10.5 13.25C11.88 13.25 13 12.13 13 10.75V9.5"
                          stroke="currentColor"
                          stroke-width="1.4"
                          stroke-linecap="round"
                        />
                        <circle cx="13" cy="8.25" r="1.25" stroke="currentColor" stroke-width="1.3" />
                      </svg>
                      Pakar
                    </span>
                  {:else}
                    <span class="role-badge admin">
                      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                        <path
                          d="M8 2.25L12.75 4.1V7.9C12.75 10.95 10.72 13.48 8 14.25C5.28 13.48 3.25 10.95 3.25 7.9V4.1L8 2.25Z"
                          stroke="currentColor"
                          stroke-width="1.4"
                          stroke-linejoin="round"
                        />
                      </svg>
                      Admin
                    </span>
                  {/if}
                </td>

                <td>
                  {#if item.peran === 'dokter'}
                    <div class="str-cell">
                      <span class="str-number">STR {item.nomorStr ?? '-'}</span>
                      {#if item.statusVerifikasi === 'VERIFIED'}
                        <span class="status-badge verified">STR Terverifikasi</span>
                      {:else if item.statusVerifikasi === 'REJECTED'}
                        <span class="status-badge rejected">Ditolak</span>
                      {:else}
                        <span class="status-badge pending">Menunggu Verifikasi</span>
                      {/if}
                    </div>
                  {:else}
                    <span class="no-str">Tidak memerlukan STR</span>
                  {/if}
                </td>

                <td>
                  {#if item.statusAkun === 'Aktif'}
                    <span class="account-badge aktif">Aktif</span>
                  {:else if item.statusAkun === 'Tertunda'}
                    <span class="account-badge tertunda">Tertunda</span>
                  {:else}
                    <span class="account-badge nonaktif">Nonaktif</span>
                  {/if}
                </td>

                <td class="actions-cell">
                  {#if item.peran === 'dokter' && item.statusVerifikasi === 'PENDING' && item.statusAkun === 'Tertunda'}
                    <div class="action-group">
                      <button
                        type="button"
                        class="btn-approve"
                        disabled={busyUserId === item.id}
                        onclick={() => handleApprove(item)}
                      >
                        {busyUserId === item.id ? 'Menyimpan...' : 'Setujui'}
                      </button>
                      <button
                        type="button"
                        class="btn-danger-outline"
                        disabled={busyUserId === item.id}
                        onclick={() => openConfirm('reject', item)}
                      >
                        Tolak
                      </button>
                    </div>
                  {:else if item.statusAkun === 'Aktif'}
                    {#if item.isSelf}
                      <button
                        type="button"
                        class="btn-self-disabled"
                        disabled
                        title="Anda tidak dapat menonaktifkan akun Anda sendiri"
                      >
                        Akun Anda
                      </button>
                    {:else}
                      <button
                        type="button"
                        class="btn-danger-outline"
                        disabled={busyUserId === item.id}
                        onclick={() => openConfirm('deactivate', item)}
                      >
                        Nonaktifkan akun
                      </button>
                    {/if}
                  {:else if item.statusAkun === 'Nonaktif'}
                    <div class="action-group">
                      {#if item.statusVerifikasi !== 'REJECTED'}
                        <button
                          type="button"
                          class="btn-activate-outline"
                          disabled={busyUserId === item.id}
                          onclick={() => openConfirm('activate', item)}
                        >
                          Aktifkan kembali
                        </button>
                      {/if}
                      {#if item.peran === 'dokter'}
                        <button
                          type="button"
                          class="btn-danger-outline"
                          disabled={busyUserId === item.id}
                          onclick={() => openConfirm('delete', item)}
                        >
                          Hapus akun
                        </button>
                      {/if}
                    </div>
                  {:else}
                    <span class="inactive-note">Tidak aktif</span>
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
          Memuat daftar staf...
        {:else if isEmptyView}
          Menampilkan 0 dari 0 staf
        {:else}
          Menampilkan {rangeStart}–{rangeEnd} dari {total} staf
        {/if}
      </span>

      <nav class="pagination" aria-label="Paginasi tabel pengguna">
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

{#if confirmModal}
  <div class="modal-overlay" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) closeConfirm(); }}>
    <div
      class="modal-box"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div class="modal-head">
        <h3 id="confirm-modal-title">
          {#if confirmModal.kind === 'reject'}
            Tolak Verifikasi STR
          {:else if confirmModal.kind === 'deactivate'}
            Nonaktifkan Akun Staf
          {:else if confirmModal.kind === 'activate'}
            Aktifkan Kembali Akun
          {:else}
            Hapus Akun Pakar
          {/if}
        </h3>
        <button
          type="button"
          class="modal-x"
          aria-label="Tutup dialog"
          disabled={modalBusy}
          onclick={closeConfirm}
        >
          &times;
        </button>
      </div>

      <p class="modal-desc">
        {#if confirmModal.kind === 'reject'}
          Apakah Anda yakin menolak verifikasi <strong>STR {confirmModal.user.nomorStr ?? '-'}</strong> milik
          <strong>{confirmModal.user.nama}</strong>? Status verifikasi akan menjadi <strong>Ditolak</strong> dan akun tidak dapat digunakan.
        {:else if confirmModal.kind === 'deactivate'}
          Apakah Anda yakin menonaktifkan akun <strong>{confirmModal.user.nama}</strong> ({confirmModal.user.peran === 'dokter' ? 'Pakar' : 'Admin'})?
          Sesi aktif akun ini akan segera dihentikan. Setelah berstatus Nonaktif, akun dapat diaktifkan kembali atau dihapus.
        {:else if confirmModal.kind === 'activate'}
          Apakah Anda yakin mengaktifkan kembali akun <strong>{confirmModal.user.nama}</strong> ({confirmModal.user.peran === 'dokter' ? 'Pakar' : 'Admin'})?
          {#if confirmModal.user.peran === 'dokter'}
            Status verifikasi STR sebelumnya tetap dipertahankan dan akun dapat masuk kembali.
          {:else}
            Akun dapat langsung masuk kembali ke Portal Admin Screna.
          {/if}
        {:else}
          Apakah Anda yakin ingin <strong>menghapus permanen</strong> akun Pakar <strong>{confirmModal.user.nama}</strong> ({confirmModal.user.email})?
          Tindakan ini tidak dapat dibatalkan dan akan dicatat ke Log Audit.
        {/if}
      </p>

      {#if confirmModal.kind === 'reject' || confirmModal.kind === 'deactivate'}
        <label class="modal-field">
          <span>
            {confirmModal.kind === 'reject' ? 'Alasan penolakan (opsional)' : 'Alasan penonaktifan (opsional)'}
          </span>
          <textarea
            rows="3"
            maxlength="300"
            placeholder={confirmModal.kind === 'reject'
              ? 'Contoh: Nomor STR tidak sesuai atau sudah kedaluwarsa'
              : 'Contoh: Staf sudah tidak bertugas di instansi'}
            bind:value={modalReason}
            disabled={modalBusy}
          ></textarea>
        </label>
      {/if}

      <div class="modal-actions">
        <button type="button" class="btn-cancel" disabled={modalBusy} onclick={closeConfirm}>Batal</button>
        {#if confirmModal.kind === 'activate'}
          <button type="button" class="btn-activate-solid" disabled={modalBusy} onclick={submitConfirm}>
            {modalBusy ? 'Mengaktifkan...' : 'Aktifkan Kembali'}
          </button>
        {:else}
          <button type="button" class="btn-danger-solid" disabled={modalBusy} onclick={submitConfirm}>
            {#if modalBusy}
              Memproses...
            {:else if confirmModal.kind === 'reject'}
              Tolak STR
            {:else if confirmModal.kind === 'delete'}
              Hapus Akun
            {:else}
              Nonaktifkan Akun
            {/if}
          </button>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .users-section {
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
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
    color: #1f2933;
    letter-spacing: -0.01em;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .section-copy p {
    margin: 0;
    font-size: 0.88rem;
    color: #616e7c;
  }

  .section-controls {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .state-toggle {
    display: inline-flex;
    align-items: center;
    background: #eef2f6;
    border: 1px solid #dce3ea;
    border-radius: 9px;
    padding: 3px;
    gap: 2px;
  }

  .state-toggle button {
    border: none;
    background: transparent;
    color: #52606d;
    border-radius: 7px;
    padding: 0.36rem 0.72rem;
    font: 600 0.8rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
    transition:
      background-color 0.15s ease,
      color 0.15s ease;
  }

  .state-toggle button:hover {
    color: #1f2933;
  }

  .state-toggle button.active {
    background: #ffffff;
    color: #0e7c7b;
    box-shadow: 0 1px 2px rgba(31, 41, 51, 0.1);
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

  .table-card {
    background: #ffffff;
    border: 1px solid #e4e9ef;
    border-radius: 14px;
    overflow: hidden;
    box-shadow: 0 1px 3px rgba(31, 41, 51, 0.03);
  }

  .table-scroll {
    overflow-x: auto;
  }

  .staff-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.88rem;
  }

  .staff-table thead th {
    background: #f8fafc;
    color: #52606d;
    font-size: 0.78rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    padding: 0.85rem 1.15rem;
    border-bottom: 1px solid #e4e9ef;
    white-space: nowrap;
  }

  .staff-table tbody td {
    padding: 0.95rem 1.15rem;
    border-bottom: 1px solid #eef2f6;
    vertical-align: middle;
    color: #1f2933;
  }

  .staff-table tbody tr:last-child td {
    border-bottom: none;
  }

  .staff-table tbody tr:hover td {
    background: #fafcfd;
  }

  .col-actions {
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
    color: #0e7c7b;
  }

  .sort-icon {
    width: 15px;
    height: 15px;
  }

  .user-cell {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    min-width: 190px;
  }

  .user-name {
    font-weight: 700;
    color: #1f2933;
    line-height: 1.3;
  }

  .user-email {
    font-size: 0.82rem;
    color: #616e7c;
  }

  .role-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.28rem 0.65rem;
    border-radius: 999px;
    font-size: 0.78rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .role-badge svg {
    width: 14px;
    height: 14px;
  }

  .role-badge.pakar {
    background: #e6f4f3;
    color: #0e7c7b;
  }

  .role-badge.admin {
    background: #eef2f6;
    color: #334e68;
  }

  .str-cell {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.32rem;
    min-width: 190px;
  }

  .str-number {
    font-family: var(--font-mono);
    font-size: 0.8rem;
    font-weight: 600;
    color: #334e68;
  }

  .no-str {
    font-size: 0.84rem;
    color: #7b8794;
  }

  .status-badge,
  .account-badge {
    display: inline-flex;
    align-items: center;
    padding: 0.22rem 0.62rem;
    border-radius: 999px;
    font-size: 0.76rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .status-badge.pending,
  .account-badge.tertunda {
    background: #fff4e0;
    color: #b45309;
    border: 1px solid #f7d794;
  }

  .status-badge.verified,
  .account-badge.aktif {
    background: #e8f5e9;
    color: #2e7d32;
    border: 1px solid #c8e6c9;
  }

  .status-badge.rejected,
  .account-badge.nonaktif {
    background: #fdecea;
    color: #c62828;
    border: 1px solid #f5c6cb;
  }

  .actions-cell {
    text-align: right;
    white-space: nowrap;
  }

  .action-group {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.5rem;
  }

  .btn-approve {
    border: 1px solid #0e7c7b;
    background: #0e7c7b;
    color: #ffffff;
    border-radius: 8px;
    padding: 0.45rem 0.85rem;
    font: 600 0.82rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
    transition: background-color 0.15s ease;
  }

  .btn-approve:hover:not(:disabled) {
    background: #0b6362;
  }

  .btn-danger-outline {
    border: 1px solid #c62828;
    background: #ffffff;
    color: #c62828;
    border-radius: 8px;
    padding: 0.45rem 0.85rem;
    font: 600 0.82rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
    transition: background-color 0.15s ease;
  }

  .btn-danger-outline:hover:not(:disabled) {
    background: #fdecea;
  }

  .btn-activate-outline {
    border: 1.5px solid #0e7c7b;
    background: #ffffff;
    color: #0e7c7b;
    border-radius: 8px;
    padding: 0.45rem 0.85rem;
    font: 600 0.82rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
    transition: background-color 0.15s ease;
  }

  .btn-activate-outline:hover:not(:disabled) {
    background: #e6f4f3;
  }

  .btn-approve:disabled,
  .btn-danger-outline:disabled,
  .btn-activate-outline:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .btn-self-disabled {
    border: 1px solid #dce3ea;
    background: #f5f7fa;
    color: #7b8794;
    border-radius: 8px;
    padding: 0.45rem 0.85rem;
    font: 600 0.8rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: not-allowed;
  }

  .inactive-note {
    font-size: 0.82rem;
    color: #7b8794;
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
    color: #616e7c;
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
    color: #1f2933;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .empty-state p {
    margin: 0;
    font-size: 0.86rem;
    color: #616e7c;
    max-width: 44ch;
  }

  .reset-btn {
    margin-top: 0.5rem;
    border: 1.5px solid #c9e2e1;
    background: #ffffff;
    color: #0e7c7b;
    border-radius: 8px;
    padding: 0.48rem 0.95rem;
    font: 600 0.82rem var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
  }

  .reset-btn:hover {
    background: #e6f4f3;
    border-color: #0e7c7b;
  }

  .table-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1rem;
    flex-wrap: wrap;
    padding: 0.85rem 1.15rem;
    border-top: 1px solid #eef2f6;
    background: #fafcfd;
  }

  .table-count {
    font-size: 0.82rem;
    color: #616e7c;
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
    border: 1px solid #dce3ea;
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
    background: #e6f4f3;
    border-color: #0e7c7b;
    color: #0e7c7b;
  }

  .page-num.active {
    background: #0e7c7b;
    border-color: #0e7c7b;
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
    animation: sk-move 1.3s ease infinite;
  }

  .sk-name {
    width: 150px;
    height: 14px;
    margin-bottom: 6px;
  }

  .sk-email {
    width: 120px;
    height: 11px;
  }

  .sk-pill {
    width: 72px;
    height: 24px;
    border-radius: 999px;
  }

  .sk-pill.sm {
    width: 62px;
  }

  .sk-str {
    width: 165px;
    height: 12px;
    margin-bottom: 6px;
  }

  .sk-badge {
    width: 112px;
    height: 22px;
    border-radius: 999px;
  }

  .sk-action {
    width: 120px;
    height: 30px;
    margin-left: auto;
  }

  @keyframes sk-move {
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
    max-width: 460px;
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

  .modal-field {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    font-size: 0.84rem;
    font-weight: 600;
    color: #1f2933;
  }

  .modal-field textarea {
    min-height: 84px;
    padding: 0.65rem 0.85rem;
    border: 1.5px solid #dce3ea;
    border-radius: 10px;
    font: 400 0.88rem/1.45 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    color: #1f2933;
    resize: vertical;
  }

  .modal-field textarea:focus {
    outline: none;
    border-color: #0e7c7b;
    box-shadow: 0 0 0 3px rgba(14, 124, 123, 0.14);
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

  .btn-danger-solid {
    border: none;
    background: #c62828;
    color: #ffffff;
    border-radius: 9px;
    padding: 0.62rem 1.1rem;
    font: 600 0.86rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
  }

  .btn-danger-solid:hover:not(:disabled) {
    background: #a51f1f;
  }

  .btn-activate-solid {
    border: none;
    background: #0e7c7b;
    color: #ffffff;
    border-radius: 9px;
    padding: 0.62rem 1.1rem;
    font: 600 0.86rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
  }

  .btn-activate-solid:hover:not(:disabled) {
    background: #0b6362;
  }

  .btn-cancel:disabled,
  .btn-danger-solid:disabled,
  .btn-activate-solid:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
</style>
