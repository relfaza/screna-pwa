<script lang="ts">
  import { errorMessage } from '../../lib/api';
  import {
    activateStaffAccount,
    approveStaffStr,
    createPakarStaff,
    deactivateStaffAccount,
    deleteStaffAccount,
    fetchAdminStaff,
    rejectStaffStr,
    resetStaffPassword,
    type AdminStaffItem,
    type StaffSort,
  } from '../../lib/adminUsers';

  type ConfirmModalState =
    | { kind: 'reject'; user: AdminStaffItem }
    | { kind: 'deactivate'; user: AdminStaffItem }
    | { kind: 'activate'; user: AdminStaffItem }
    | { kind: 'delete'; user: AdminStaffItem }
    | { kind: 'reset-password'; user: AdminStaffItem }
    | null;

  interface Props {
    searchQuery?: string;
    onDataChanged?: () => void;
  }

  let { searchQuery = '', onDataChanged }: Props = $props();

  const PAGE_SIZE = 8;

  let sort = $state<StaffSort>('nama_asc');
  let page = $state(1);

  let items = $state<AdminStaffItem[]>([]);
  let total = $state(0);
  let totalPages = $state(1);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);

  // Banner kata sandi sementara (tampil satu kali setelah Admin membuat akun atau mereset sandi)
  let tempCredential = $state<{ nama: string; email: string; password: string } | null>(null);
  let copiedTemp = $state(false);

  // Modal Tambah Akun Pakar (K3)
  let showCreateModal = $state(false);
  let createBusy = $state(false);
  let createError = $state<string | null>(null);
  let formNama = $state('');
  let formEmail = $state('');
  let formHp = $state('');
  let formStr = $state('');
  let formInstansi = $state('');
  let formSpesialisasi = $state('');
  let formPassword = $state('');

  let busyUserId = $state<number | null>(null);
  let confirmModal = $state<ConfirmModalState>(null);
  let modalReason = $state('');
  let modalBusy = $state(false);

  let lastQueryKey = '\0';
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

  const isEmptyView = $derived(!loading && !error && items.length === 0);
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

  function openCreateModal() {
    formNama = '';
    formEmail = '';
    formHp = '';
    formStr = '';
    formInstansi = '';
    formSpesialisasi = '';
    formPassword = '';
    createError = null;
    showCreateModal = true;
  }

  function closeCreateModal() {
    if (createBusy) return;
    showCreateModal = false;
    createError = null;
  }

  async function submitCreatePakar(e: SubmitEvent) {
    e.preventDefault();
    if (createBusy) return;
    createError = null;

    if (formNama.trim().length < 2) {
      createError = 'Nama lengkap dokter minimal 2 karakter.';
      return;
    }
    if (!formEmail.trim().includes('@')) {
      createError = 'Format email dokter tidak valid.';
      return;
    }
    if (formStr.trim().length < 6) {
      createError = 'Nomor STR wajib diisi (minimal 6 karakter).';
      return;
    }
    if (formPassword.trim() && (formPassword.trim().length < 8 || !/[A-Za-z]/.test(formPassword) || !/\d/.test(formPassword))) {
      createError = 'Kata sandi awal opsional harus minimal 8 karakter dengan kombinasi huruf dan angka.';
      return;
    }

    createBusy = true;
    try {
      const res = await createPakarStaff({
        nama: formNama.trim(),
        email: formEmail.trim(),
        noHp: formHp.trim() || undefined,
        nomorStr: formStr.trim(),
        instansi: formInstansi.trim() || undefined,
        spesialisasi: formSpesialisasi.trim() || undefined,
        passwordSementara: formPassword.trim() || undefined,
      });
      showCreateModal = false;
      notice = res.message;
      if (res.item && res.temporaryPassword) {
        tempCredential = {
          nama: res.item.nama,
          email: res.item.email,
          password: res.temporaryPassword,
        };
      }
      copiedTemp = false;
      await loadStaff(1);
      onDataChanged?.();
    } catch (err) {
      createError = errorMessage(err);
    } finally {
      createBusy = false;
    }
  }

  async function copyTempCredential() {
    if (!tempCredential) return;
    const text = `Akun Pakar Screna\nEmail: ${tempCredential.email}\nKata sandi sementara: ${tempCredential.password}`;
    try {
      await navigator.clipboard.writeText(text);
      copiedTemp = true;
    } catch {
      copiedTemp = false;
    }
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

  function openConfirm(kind: NonNullable<ConfirmModalState>['kind'], user: AdminStaffItem) {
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
      if (kind === 'reset-password') {
        const res = await resetStaffPassword(user.id);
        notice = res.message;
        if (res.temporaryPassword) {
          tempCredential = {
            nama: user.nama,
            email: user.email,
            password: res.temporaryPassword,
          };
        }
        copiedTemp = false;
      } else {
        const res =
          kind === 'reject'
            ? await rejectStaffStr(user.id, user.nama, modalReason)
            : kind === 'deactivate'
              ? await deactivateStaffAccount(user.id, user.nama, modalReason)
              : kind === 'activate'
                ? await activateStaffAccount(user.id, user.nama)
                : await deleteStaffAccount(user.id);
        notice = res.message;
      }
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
    if (e.key === 'Escape') {
      if (confirmModal && !modalBusy) closeConfirm();
      if (showCreateModal && !createBusy) closeCreateModal();
    }
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<section class="users-section" aria-labelledby="users-heading">
  <div class="section-top">
    <div class="section-copy">
      <h2 id="users-heading">Manajemen Pengguna Staf</h2>
      <p>Tambah akun Ahli Pakar terverifikasi (K3), kelola STR, reset kata sandi, dan atur status akses.</p>
    </div>

    <div class="section-controls">
      <button type="button" class="btn-add-pakar" onclick={openCreateModal}>
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 4.5V15.5M4.5 10H15.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
        <span>Tambah Akun Pakar</span>
      </button>
    </div>
  </div>

  {#if tempCredential}
    <div class="temp-cred-card" role="status" aria-live="polite">
      <div class="temp-cred-copy">
        <span class="temp-kicker">Kredensial Sementara (Tampil Sekali)</span>
        <p>
          Berikan kata sandi sementara berikut kepada <strong>{tempCredential.nama}</strong> ({tempCredential.email}).
          Staf wajib mengganti kata sandi saat login pertama.
        </p>
        <div class="temp-code-row">
          <code>{tempCredential.password}</code>
          <button type="button" class="btn-copy" onclick={copyTempCredential}>
            {copiedTemp ? 'Tersalin' : 'Salin Kredensial'}
          </button>
        </div>
      </div>
      <button
        type="button"
        class="toast-close"
        aria-label="Tutup kredensial sementara"
        onclick={() => (tempCredential = null)}
      >
        &times;
      </button>
    </div>
  {/if}

  {#if notice}
    <div class="toast success" role="status" aria-live="polite">
      <span>{notice}</span>
      <button type="button" class="toast-close" onclick={() => (notice = null)} aria-label="Tutup notifikasi">
        &times;
      </button>
    </div>
  {/if}

  {#if error}
    <div class="toast danger" role="alert">
      <span>{error}</span>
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
                    stroke={sort === 'nama_asc' ? 'var(--screna-primary)' : 'currentColor'}
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                  <path
                    d="M5.5 9.75L8 12.25L10.5 9.75"
                    stroke={sort === 'nama_desc' ? 'var(--screna-primary)' : 'currentColor'}
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </button>
            </th>
            <th>Peran</th>
            <th>Status Verifikasi &amp; STR</th>
            <th>Status Akun</th>
            <th class="col-actions">Aksi</th>
          </tr>
        </thead>

        <tbody>
          {#if loading}
            {#each [1, 2, 3, 4] as row (row)}
              <tr aria-hidden="true">
                <td><div class="sk sk-name"></div></td>
                <td><div class="sk sk-pill"></div></td>
                <td><div class="sk sk-str"></div></td>
                <td><div class="sk sk-pill"></div></td>
                <td class="col-actions"><div class="sk sk-action"></div></td>
              </tr>
            {/each}
          {:else if isEmptyView}
            <tr>
              <td colspan="5" class="empty-cell">
                <div class="empty-state">
                  <h3>Tidak ada data staf</h3>
                  <p>
                    {#if searchQuery.trim()}
                      Tidak ditemukan staf yang cocok dengan kata kunci pencarian saat ini.
                    {:else}
                      Belum ada akun Pakar atau Admin terdaftar. Klik Tambah Akun Pakar untuk memulai.
                    {/if}
                  </p>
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
                    <span class="role-badge pakar">Ahli Pakar</span>
                  {:else}
                    <span class="role-badge admin">Admin</span>
                  {/if}
                </td>

                <td>
                  {#if item.peran === 'dokter'}
                    <div class="str-cell">
                      <span class="str-number">STR {item.nomorStr ?? '-'}</span>
                      {#if item.statusVerifikasi === 'VERIFIED'}
                        <span class="status-badge verified">Terverifikasi</span>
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
                      <span class="self-tag">Akun Anda</span>
                    {:else}
                      <div class="action-group">
                        <button
                          type="button"
                          class="btn-sky-outline"
                          disabled={busyUserId === item.id}
                          onclick={() => openConfirm('reset-password', item)}
                        >
                          Reset Sandi
                        </button>
                        <button
                          type="button"
                          class="btn-danger-outline"
                          disabled={busyUserId === item.id}
                          onclick={() => openConfirm('deactivate', item)}
                        >
                          Nonaktifkan
                        </button>
                      </div>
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
                          Aktifkan
                        </button>
                      {/if}
                      {#if item.peran === 'dokter'}
                        <button
                          type="button"
                          class="btn-danger-outline"
                          disabled={busyUserId === item.id}
                          onclick={() => openConfirm('delete', item)}
                        >
                          Hapus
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
        {#if loading}
          Memuat daftar staf...
        {:else if isEmptyView}
          Menampilkan 0 dari 0 staf
        {:else}
          Menampilkan {rangeStart} - {rangeEnd} dari {total} staf
        {/if}
      </span>

      <nav class="pagination" aria-label="Paginasi tabel pengguna">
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

{#if showCreateModal}
  <div
    class="modal-overlay"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) closeCreateModal();
    }}
  >
    <div class="modal-box wide" role="dialog" aria-modal="true" aria-labelledby="create-pakar-title">
      <div class="modal-head">
        <div>
          <h3 id="create-pakar-title">Tambah Akun Ahli Pakar</h3>
          <p class="modal-sub">Akun yang dibuat Admin langsung berstatus STR Terverifikasi dan wajib ganti sandi saat login pertama.</p>
        </div>
        <button type="button" class="modal-x" aria-label="Tutup dialog" disabled={createBusy} onclick={closeCreateModal}>
          &times;
        </button>
      </div>

      {#if createError}
        <div class="toast danger" role="alert"><span>{createError}</span></div>
      {/if}

      <form class="create-form" novalidate onsubmit={submitCreatePakar}>
        <div class="form-grid">
          <label class="modal-field">
            <span>Nama Lengkap Dokter *</span>
            <input type="text" placeholder="dr. Andi Pratama, Sp.PD" bind:value={formNama} disabled={createBusy} />
          </label>
          <label class="modal-field">
            <span>Email Resmi *</span>
            <input type="email" placeholder="andi@screna.id" bind:value={formEmail} disabled={createBusy} />
          </label>
          <label class="modal-field">
            <span>Nomor STR *</span>
            <input type="text" placeholder="31.1.1.100.4.25.104921" bind:value={formStr} disabled={createBusy} />
          </label>
          <label class="modal-field">
            <span>Nomor HP (Opsional)</span>
            <input type="tel" placeholder="081234567890" bind:value={formHp} disabled={createBusy} />
          </label>
          <label class="modal-field">
            <span>Instansi / Faskes</span>
            <input type="text" placeholder="RSUD / Klinik Utama" bind:value={formInstansi} disabled={createBusy} />
          </label>
          <label class="modal-field">
            <span>Spesialisasi</span>
            <input type="text" placeholder="Penyakit Dalam / Umum" bind:value={formSpesialisasi} disabled={createBusy} />
          </label>
        </div>

        <label class="modal-field">
          <span>Kata Sandi Sementara (Opsional, otomatis dibuat jika kosong)</span>
          <input
            type="text"
            placeholder="Kosongkan untuk generate sandi acak yang aman"
            bind:value={formPassword}
            disabled={createBusy}
          />
        </label>

        <div class="modal-actions">
          <button type="button" class="btn-cancel" disabled={createBusy} onclick={closeCreateModal}>Batal</button>
          <button type="submit" class="btn-primary-solid" disabled={createBusy}>
            {createBusy ? 'Membuat Akun...' : 'Buat Akun Pakar'}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}

{#if confirmModal}
  <div
    class="modal-overlay"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) closeConfirm();
    }}
  >
    <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title">
      <div class="modal-head">
        <h3 id="confirm-modal-title">
          {#if confirmModal.kind === 'reject'}
            Tolak Verifikasi STR
          {:else if confirmModal.kind === 'deactivate'}
            Nonaktifkan Akun Staf
          {:else if confirmModal.kind === 'activate'}
            Aktifkan Kembali Akun
          {:else if confirmModal.kind === 'reset-password'}
            Reset Kata Sandi Staf
          {:else}
            Hapus Akun Pakar
          {/if}
        </h3>
        <button type="button" class="modal-x" aria-label="Tutup dialog" disabled={modalBusy} onclick={closeConfirm}>
          &times;
        </button>
      </div>

      <p class="modal-desc">
        {#if confirmModal.kind === 'reject'}
          Apakah Anda yakin menolak verifikasi <strong>STR {confirmModal.user.nomorStr ?? '-'}</strong> milik
          <strong>{confirmModal.user.nama}</strong>?
        {:else if confirmModal.kind === 'deactivate'}
          Nonaktifkan akun <strong>{confirmModal.user.nama}</strong>? Sesi aktif akun ini akan segera dihentikan.
        {:else if confirmModal.kind === 'activate'}
          Aktifkan kembali akun <strong>{confirmModal.user.nama}</strong> agar dapat masuk ke portal Screna?
        {:else if confirmModal.kind === 'reset-password'}
          Sistem akan membuat kata sandi sementara baru untuk <strong>{confirmModal.user.nama}</strong> dan menghentikan
          semua sesi aktifnya. Staf wajib mengganti kata sandi saat login berikutnya.
        {:else}
          Hapus permanen akun Pakar <strong>{confirmModal.user.nama}</strong> ({confirmModal.user.email})? Tindakan ini
          tidak dapat dibatalkan dan dicatat ke Log Audit.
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
        {#if confirmModal.kind === 'activate' || confirmModal.kind === 'reset-password'}
          <button type="button" class="btn-primary-solid" disabled={modalBusy} onclick={submitConfirm}>
            {#if modalBusy}
              Memproses...
            {:else if confirmModal.kind === 'reset-password'}
              Reset Kata Sandi
            {:else}
              Aktifkan Kembali
            {/if}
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
    gap: 1.1rem;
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

  .btn-add-pakar {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    min-height: 42px;
    padding: 0.55rem 1.15rem;
    border: none;
    border-radius: 999px;
    background: var(--screna-primary-gradient);
    color: #ffffff;
    font: 700 0.86rem/1 var(--screna-font);
    cursor: pointer;
    box-shadow: 0 6px 16px rgba(14, 165, 233, 0.24);
    transition: transform 0.12s ease, opacity 0.15s ease;
  }

  .btn-add-pakar:active {
    transform: scale(0.97);
  }

  .btn-add-pakar svg {
    width: 17px;
    height: 17px;
  }

  .temp-cred-card {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
    padding: 1rem 1.2rem;
    border-radius: 18px;
    background: var(--screna-accent-bg);
    border: 1px solid var(--screna-accent-border);
    color: var(--screna-text);
  }

  .temp-cred-copy {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .temp-kicker {
    font-size: 0.75rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--nila-gelap);
  }

  .temp-cred-copy p {
    margin: 0;
    font-size: 0.86rem;
    line-height: 1.45;
  }

  .temp-code-row {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
    margin-top: 0.15rem;
  }

  .temp-code-row code {
    font-size: 0.95rem;
    font-weight: 700;
    padding: 0.32rem 0.75rem;
    background: var(--screna-surface);
    border: 1px solid var(--screna-accent-border);
    border-radius: 10px;
  }

  .btn-copy {
    padding: 0.38rem 0.85rem;
    border-radius: 999px;
    border: none;
    background: var(--screna-primary);
    color: #ffffff;
    font: 600 0.8rem var(--screna-font);
    cursor: pointer;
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
    line-height: 1;
  }

  .retry-link {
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

  .staff-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.88rem;
  }

  .staff-table thead th {
    background: var(--screna-surface-2);
    color: var(--screna-text-secondary);
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    padding: 0.85rem 1.15rem;
    border-bottom: 1px solid var(--screna-border);
    white-space: nowrap;
  }

  .staff-table tbody td {
    padding: 0.92rem 1.15rem;
    border-bottom: 1px solid var(--garis-lembut);
    vertical-align: middle;
    color: var(--screna-text);
  }

  .staff-table tbody tr:last-child td {
    border-bottom: none;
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

  .sort-icon {
    width: 15px;
    height: 15px;
  }

  .user-cell {
    display: flex;
    flex-direction: column;
    gap: 0.14rem;
    min-width: 185px;
  }

  .user-name {
    font-weight: 700;
  }

  .user-email {
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
  }

  .role-badge,
  .status-badge,
  .account-badge {
    display: inline-flex;
    align-items: center;
    padding: 0.22rem 0.65rem;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .role-badge.pakar {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .role-badge.admin {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    color: var(--screna-text);
  }

  .str-cell {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.3rem;
  }

  .str-number {
    font-family: var(--font-mono);
    font-size: 0.78rem;
    color: var(--screna-text-secondary);
  }

  .no-str {
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
  }

  .status-badge.verified,
  .account-badge.aktif {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .status-badge.pending,
  .account-badge.tertunda {
    background: var(--t2-latar);
    color: var(--t2-teks);
  }

  .status-badge.rejected,
  .account-badge.nonaktif {
    background: var(--t1-latar);
    color: var(--t1-teks);
  }

  .actions-cell {
    text-align: right;
    white-space: nowrap;
  }

  .action-group {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.45rem;
  }

  .self-tag,
  .inactive-note {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
  }

  .btn-approve,
  .btn-sky-outline,
  .btn-activate-outline,
  .btn-danger-outline {
    padding: 0.38rem 0.78rem;
    border-radius: 999px;
    font: 600 0.78rem/1.1 var(--screna-font);
    cursor: pointer;
    transition: transform 0.12s ease, opacity 0.15s ease;
  }

  .btn-approve {
    border: none;
    background: var(--screna-primary);
    color: #ffffff;
  }

  .btn-sky-outline {
    border: 1px solid var(--screna-accent-border);
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .btn-activate-outline {
    border: 1px solid var(--t3-garis);
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .btn-danger-outline {
    border: 1px solid var(--t1-garis);
    background: var(--t1-latar);
    color: var(--t1-teks);
  }

  .empty-cell {
    padding: 2.5rem 1.5rem !important;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 0.4rem;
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

  .modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.45);
    backdrop-filter: blur(8px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1.25rem;
    z-index: 65;
  }

  .modal-box {
    width: 100%;
    max-width: 460px;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 22px;
    padding: 1.5rem;
    box-shadow: 0 24px 56px rgba(15, 23, 42, 0.25);
    display: flex;
    flex-direction: column;
    gap: 1rem;
    max-height: 92vh;
    overflow-y: auto;
  }

  .modal-box.wide {
    max-width: 600px;
  }

  .modal-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
  }

  .modal-head h3 {
    margin: 0 0 0.2rem;
    font-size: 1.1rem;
    font-weight: 700;
  }

  .modal-sub {
    margin: 0;
    font-size: 0.83rem;
    color: var(--screna-text-secondary);
  }

  .modal-x {
    border: none;
    background: none;
    color: var(--screna-text-secondary);
    font-size: 1.4rem;
    cursor: pointer;
    line-height: 1;
  }

  .modal-desc {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--screna-text-secondary);
  }

  .create-form {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .form-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.85rem;
  }

  .modal-field {
    display: flex;
    flex-direction: column;
    gap: 0.32rem;
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--screna-text);
  }

  .modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.65rem;
    margin-top: 0.25rem;
  }

  .btn-cancel {
    padding: 0.58rem 1.05rem;
    border-radius: 999px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
    font: 600 0.85rem var(--screna-font);
    cursor: pointer;
  }

  .btn-primary-solid {
    padding: 0.58rem 1.2rem;
    border-radius: 999px;
    border: none;
    background: var(--screna-primary-gradient);
    color: #ffffff;
    font: 700 0.85rem var(--screna-font);
    cursor: pointer;
  }

  .btn-danger-solid {
    padding: 0.58rem 1.2rem;
    border-radius: 999px;
    border: none;
    background: var(--t1);
    color: #ffffff;
    font: 700 0.85rem var(--screna-font);
    cursor: pointer;
  }

  .sk {
    height: 14px;
    border-radius: 6px;
    background: var(--screna-surface-2);
  }
  .sk-name { width: 160px; }
  .sk-pill { width: 76px; }
  .sk-str { width: 140px; }
  .sk-action { width: 120px; margin-left: auto; }

  @media (max-width: 600px) {
    .form-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
