<script lang="ts">
  import { onMount } from 'svelte';
  import { errorMessage } from '../../lib/api';
  import { formatAuditWibTime } from '../../lib/adminAuditLog';
  import {
    activateStaffAccount,
    approveStaffStr,
    createPakarStaff,
    deactivateStaffAccount,
    deleteStaffAccount,
    fetchAdminPatients,
    fetchAdminStaff,
    rejectStaffStr,
    resetStaffPassword,
    updatePatientAccountStatus,
    updateStaffAccount,
    type AdminPatientItem,
    type AdminStaffItem,
    type PatientSort,
    type PatientStatusFilter,
    type StaffRoleFilter,
    type StaffSort,
    type StaffStatusFilter,
  } from '../../lib/adminUsers';

  type ConfirmModalState =
    | { kind: 'reject'; user: AdminStaffItem }
    | { kind: 'deactivate'; user: AdminStaffItem }
    | { kind: 'activate'; user: AdminStaffItem }
    | { kind: 'delete'; user: AdminStaffItem }
    | { kind: 'reset-password'; user: AdminStaffItem }
    | { kind: 'patient-deactivate'; patient: AdminPatientItem }
    | { kind: 'patient-activate'; patient: AdminPatientItem }
    | null;

  interface Props {
    searchQuery?: string;
    onDataChanged?: () => void;
  }

  let { searchQuery = '', onDataChanged }: Props = $props();

  const PAGE_SIZE = 8;

  let activeTab = $state<'staf' | 'pasien'>('staf');

  // State tab Staf
  let staffRole = $state<StaffRoleFilter>('semua');
  let staffStatus = $state<StaffStatusFilter>('semua');
  let staffSort = $state<StaffSort>('nama_asc');
  let staffPage = $state(1);
  let staffItems = $state<AdminStaffItem[]>([]);
  let staffTotal = $state(0);
  let staffTotalPages = $state(1);
  let staffLoading = $state(true);

  // State tab Pengguna Aplikasi Android
  let patientStatus = $state<PatientStatusFilter>('semua');
  let patientSort = $state<PatientSort>('terbaru');
  let patientPage = $state(1);
  let patientItems = $state<AdminPatientItem[]>([]);
  let patientTotal = $state(0);
  let patientTotalPages = $state(1);
  let patientSummary = $state({
    totalPasien: 0,
    aktif: 0,
    nonaktif: 0,
    baru7Hari: 0,
    patuhPrivasi: 0,
  });
  let patientLoading = $state(false);

  // Metrik ringkas untuk kartu atas
  let doctorVerifiedCount = $state(0);
  let doctorPendingCount = $state(0);
  let inactiveTotalCount = $state(0);

  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);

  let tempCredential = $state<{ nama: string; email: string; password: string } | null>(null);
  let copiedTemp = $state(false);

  // Modal Tambah Akun Dokter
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
  let formStatusVerifikasi = $state<'VERIFIED' | 'PENDING'>('VERIFIED');

  // Modal Ubah Data Dokter
  let editTarget = $state<AdminStaffItem | null>(null);
  let editNama = $state('');
  let editHp = $state('');
  let editStr = $state('');
  let editSpesialisasi = $state('');
  let editInstansi = $state('');
  let editBusy = $state(false);
  let editError = $state<string | null>(null);

  let busyUserId = $state<number | null>(null);
  let confirmModal = $state<ConfirmModalState>(null);
  let modalReason = $state('');
  let modalBusy = $state(false);

  let lastStaffKey = '\0';
  let lastPatientKey = '\0';
  let staffSeq = 0;
  let patientSeq = 0;

  const STAFF_FILTERS: Array<{ id: string; label: string; peran: StaffRoleFilter; status: StaffStatusFilter }> = [
    { id: 'semua', label: 'Semua Staf', peran: 'semua', status: 'semua' },
    { id: 'pending', label: 'Menunggu STR', peran: 'dokter', status: 'pending' },
    { id: 'dokter_aktif', label: 'Dokter Aktif', peran: 'dokter', status: 'aktif' },
    { id: 'admin', label: 'Admin', peran: 'admin', status: 'semua' },
    { id: 'nonaktif', label: 'Nonaktif', peran: 'semua', status: 'nonaktif' },
  ];
  let activeStaffChip = $state('semua');

  function selectStaffChip(chipId: string) {
    const f = STAFF_FILTERS.find((x) => x.id === chipId);
    if (!f) return;
    activeStaffChip = f.id;
    staffRole = f.peran;
    staffStatus = f.status;
  }

  async function loadSummaryCounts() {
    try {
      const [docVerified, docPending, allInactive, pRes] = await Promise.all([
        fetchAdminStaff({ peran: 'dokter', status: 'aktif', q: '', sort: 'nama_asc', page: 1, pageSize: 1 }),
        fetchAdminStaff({ peran: 'dokter', status: 'pending', q: '', sort: 'nama_asc', page: 1, pageSize: 1 }),
        fetchAdminStaff({ peran: 'semua', status: 'nonaktif', q: '', sort: 'nama_asc', page: 1, pageSize: 1 }),
        fetchAdminPatients({ status: 'semua', q: '', sort: 'terbaru', page: 1, pageSize: 1 }),
      ]);
      doctorVerifiedCount = docVerified.total;
      doctorPendingCount = docPending.total;
      patientSummary = pRes.ringkasan;
      inactiveTotalCount = allInactive.total + pRes.ringkasan.nonaktif;
    } catch {
      // Abaikan jika gagal memuat angka ringkas sementara
    }
  }

  async function loadStaff(targetPage = staffPage) {
    const seq = ++staffSeq;
    staffLoading = true;
    error = null;
    try {
      const res = await fetchAdminStaff({
        peran: staffRole,
        status: staffStatus,
        q: searchQuery,
        sort: staffSort,
        page: targetPage,
        pageSize: PAGE_SIZE,
      });
      if (seq !== staffSeq) return;
      staffItems = res.items;
      staffTotal = res.total;
      staffPage = res.page;
      staffTotalPages = res.totalPages;
    } catch (err) {
      if (seq !== staffSeq) return;
      error = errorMessage(err);
    } finally {
      if (seq === staffSeq) staffLoading = false;
    }
  }

  async function loadPatients(targetPage = patientPage) {
    const seq = ++patientSeq;
    patientLoading = true;
    error = null;
    try {
      const res = await fetchAdminPatients({
        status: patientStatus,
        q: searchQuery,
        sort: patientSort,
        page: targetPage,
        pageSize: PAGE_SIZE,
      });
      if (seq !== patientSeq) return;
      patientItems = res.items;
      patientTotal = res.total;
      patientPage = res.page;
      patientTotalPages = res.totalPages;
      patientSummary = res.ringkasan;
    } catch (err) {
      if (seq !== patientSeq) return;
      error = errorMessage(err);
    } finally {
      if (seq === patientSeq) patientLoading = false;
    }
  }

  onMount(() => {
    void loadSummaryCounts();
  });

  $effect(() => {
    const key = `${activeTab}|${staffRole}|${staffStatus}|${searchQuery.trim()}|${staffSort}`;
    if (activeTab === 'staf' && key !== lastStaffKey) {
      lastStaffKey = key;
      staffPage = 1;
      void loadStaff(1);
    }
  });

  $effect(() => {
    const key = `${activeTab}|${patientStatus}|${searchQuery.trim()}|${patientSort}`;
    if (activeTab === 'pasien' && key !== lastPatientKey) {
      lastPatientKey = key;
      patientPage = 1;
      void loadPatients(1);
    }
  });

  const staffEmpty = $derived(!staffLoading && !error && staffItems.length === 0);
  const staffStart = $derived(staffEmpty || staffTotal === 0 ? 0 : (staffPage - 1) * PAGE_SIZE + 1);
  const staffEnd = $derived(staffEmpty || staffTotal === 0 ? 0 : Math.min(staffPage * PAGE_SIZE, staffTotal));
  const staffPages = $derived(Array.from({ length: staffTotalPages }, (_, i) => i + 1));

  const patientEmpty = $derived(!patientLoading && !error && patientItems.length === 0);
  const patientStart = $derived(patientEmpty || patientTotal === 0 ? 0 : (patientPage - 1) * PAGE_SIZE + 1);
  const patientEnd = $derived(patientEmpty || patientTotal === 0 ? 0 : Math.min(patientPage * PAGE_SIZE, patientTotal));
  const patientPages = $derived(Array.from({ length: patientTotalPages }, (_, i) => i + 1));

  function openCreateModal() {
    formNama = '';
    formEmail = '';
    formHp = '';
    formStr = '';
    formInstansi = '';
    formSpesialisasi = '';
    formPassword = '';
    formStatusVerifikasi = 'VERIFIED';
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
        statusVerifikasi: formStatusVerifikasi,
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
      activeTab = 'staf';
      selectStaffChip('semua');
      await Promise.all([loadStaff(1), loadSummaryCounts()]);
      onDataChanged?.();
    } catch (err) {
      createError = errorMessage(err);
    } finally {
      createBusy = false;
    }
  }

  async function copyTempCredential() {
    if (!tempCredential) return;
    const text = `Akun Dokter Pakar Screna\nEmail: ${tempCredential.email}\nKata sandi sementara: ${tempCredential.password}`;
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
      await Promise.all([loadStaff(staffPage), loadSummaryCounts()]);
      onDataChanged?.();
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busyUserId = null;
    }
  }

  function openConfirm(state: ConfirmModalState) {
    modalReason = '';
    confirmModal = state;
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
    const current = confirmModal;
    try {
      if (current.kind === 'patient-deactivate') {
        const alasan = modalReason.trim();
        if (alasan.length < 3) {
          error = 'Alasan penonaktifan akun pengguna wajib diisi (minimal 3 karakter).';
          modalBusy = false;
          return;
        }
        const res = await updatePatientAccountStatus(current.patient.id, false, alasan);
        notice = res.message;
        await Promise.all([loadPatients(patientPage), loadSummaryCounts()]);
      } else if (current.kind === 'patient-activate') {
        const res = await updatePatientAccountStatus(current.patient.id, true);
        notice = res.message;
        await Promise.all([loadPatients(patientPage), loadSummaryCounts()]);
      } else if (current.kind === 'reset-password') {
        const res = await resetStaffPassword(current.user.id);
        notice = res.message;
        if (res.temporaryPassword) {
          tempCredential = {
            nama: current.user.nama,
            email: current.user.email,
            password: res.temporaryPassword,
          };
        }
        copiedTemp = false;
        await Promise.all([loadStaff(staffPage), loadSummaryCounts()]);
      } else {
        const res =
          current.kind === 'reject'
            ? await rejectStaffStr(current.user.id, current.user.nama, modalReason)
            : current.kind === 'deactivate'
              ? await deactivateStaffAccount(current.user.id, current.user.nama, modalReason)
              : current.kind === 'activate'
                ? await activateStaffAccount(current.user.id, current.user.nama)
                : await deleteStaffAccount(current.user.id);
        notice = res.message;
        await Promise.all([loadStaff(staffPage), loadSummaryCounts()]);
      }
      confirmModal = null;
      modalReason = '';
      onDataChanged?.();
    } catch (err) {
      error = errorMessage(err);
    } finally {
      modalBusy = false;
    }
  }

  function openEditModal(user: AdminStaffItem) {
    editTarget = user;
    editNama = user.nama;
    editHp = user.noHp ?? '';
    editStr = user.nomorStr ?? '';
    editSpesialisasi = user.spesialisasi ?? 'Dokter Umum';
    editInstansi = user.instansi ?? '';
    editError = null;
  }

  function closeEditModal() {
    if (editBusy) return;
    editTarget = null;
    editError = null;
  }

  async function submitEditDoctor(e: SubmitEvent) {
    e.preventDefault();
    if (!editTarget || editBusy) return;
    editError = null;
    if (editNama.trim().length < 2) {
      editError = 'Nama lengkap dokter minimal 2 karakter.';
      return;
    }
    if (editTarget.peran === 'dokter' && editStr.replace(/\D/g, '').length < 6) {
      editError = 'Nomor STR wajib diisi (minimal 6 digit angka).';
      return;
    }
    editBusy = true;
    try {
      const res = await updateStaffAccount(editTarget.id, {
        nama: editNama.trim(),
        noHp: editHp.trim() || null,
        ...(editTarget.peran === 'dokter'
          ? {
              nomorStr: editStr.trim(),
              spesialisasi: editSpesialisasi.trim() || 'Dokter Umum',
              instansi: editInstansi.trim() || 'Puskesmas / Klinik',
            }
          : {}),
      });
      editTarget = null;
      notice = res.message;
      await Promise.all([loadStaff(staffPage), loadSummaryCounts()]);
      onDataChanged?.();
    } catch (err) {
      editError = errorMessage(err);
    } finally {
      editBusy = false;
    }
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      if (confirmModal && !modalBusy) closeConfirm();
      if (showCreateModal && !createBusy) closeCreateModal();
      if (editTarget && !editBusy) closeEditModal();
    }
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<section class="users-section" aria-labelledby="users-heading">
  <div class="section-top">
    <div class="section-copy">
      <h2 id="users-heading">Dokter &amp; Pengguna</h2>
      <p>Buat akun dokter, setujui STR sebagai pakar, serta awasi status akun pengguna aplikasi Android.</p>
    </div>

    <button type="button" class="btn-primary" onclick={openCreateModal}>
      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M10 4.5V15.5M4.5 10H15.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </svg>
      <span>Buat Akun Dokter</span>
    </button>
  </div>

  <!-- 4 KPI Ringkas -->
  <div class="mini-stats">
    <article class="glass-stat">
      <span>Dokter Terverifikasi</span>
      <strong>{doctorVerifiedCount}</strong>
    </article>
    <article class="glass-stat">
      <span>Menunggu Verifikasi STR</span>
      <strong class:warn={doctorPendingCount > 0}>{doctorPendingCount}</strong>
    </article>
    <article class="glass-stat">
      <span>Pengguna Android Aktif</span>
      <strong>{patientSummary.aktif}</strong>
    </article>
    <article class="glass-stat">
      <span>Total Akun Nonaktif</span>
      <strong>{inactiveTotalCount}</strong>
    </article>
  </div>

  <!-- Segmented Control -->
  <div class="seg-row">
    <div class="segmented" role="tablist" aria-label="Kategori pengguna">
      <button
        type="button"
        role="tab"
        class:active={activeTab === 'staf'}
        aria-selected={activeTab === 'staf'}
        onclick={() => (activeTab = 'staf')}
      >
        Tim Dokter &amp; Admin
      </button>
      <button
        type="button"
        role="tab"
        class:active={activeTab === 'pasien'}
        aria-selected={activeTab === 'pasien'}
        onclick={() => (activeTab = 'pasien')}
      >
        Pengguna Aplikasi Android ({patientSummary.totalPasien})
      </button>
    </div>
  </div>

  {#if tempCredential}
    <div class="glass-cred" role="status" aria-live="polite">
      <div class="cred-copy">
        <span class="cred-kicker">Kredensial Sementara (Hanya Tampil Sekali)</span>
        <p>
          Serahkan kata sandi sementara berikut kepada <strong>{tempCredential.nama}</strong> ({tempCredential.email}).
          Dokter wajib mengganti kata sandi saat masuk pertama kali.
        </p>
        <div class="cred-row">
          <code>{tempCredential.password}</code>
          <button type="button" class="btn-glass sm" onclick={copyTempCredential}>
            {copiedTemp ? 'Tersalin' : 'Salin Kredensial'}
          </button>
        </div>
      </div>
      <button type="button" class="close-x" aria-label="Tutup kredensial" onclick={() => (tempCredential = null)}>
        &times;
      </button>
    </div>
  {/if}

  {#if notice}
    <div class="toast success" role="status" aria-live="polite">
      <span>{notice}</span>
      <button type="button" class="close-x" aria-label="Tutup notifikasi" onclick={() => (notice = null)}>
        &times;
      </button>
    </div>
  {/if}

  {#if error}
    <div class="toast danger" role="alert">
      <span>{error}</span>
      <button
        type="button"
        class="retry-link"
        onclick={() => (activeTab === 'staf' ? loadStaff(staffPage) : loadPatients(patientPage))}
      >
        Muat ulang
      </button>
    </div>
  {/if}

  {#if activeTab === 'staf'}
    <div class="chip-bar" role="group" aria-label="Filter status staf">
      {#each STAFF_FILTERS as f (f.id)}
        <button
          type="button"
          class="filter-chip"
          class:active={activeStaffChip === f.id}
          onclick={() => selectStaffChip(f.id)}
        >
          {f.label}
        </button>
      {/each}
    </div>

    <div class="glass-table-card">
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>
                <button
                  type="button"
                  class="sort-btn"
                  onclick={() => (staffSort = staffSort === 'nama_asc' ? 'nama_desc' : 'nama_asc')}
                >
                  <span>Nama &amp; Kontak</span>
                </button>
              </th>
              <th>Peran &amp; Instansi</th>
              <th>STR &amp; Verifikasi</th>
              <th>Kontribusi</th>
              <th>Status Akun</th>
              <th class="col-actions">Aksi</th>
            </tr>
          </thead>

          <tbody>
            {#if staffLoading}
              {#each [1, 2, 3, 4] as row (row)}
                <tr aria-hidden="true">
                  <td><div class="sk sk-wide"></div></td>
                  <td><div class="sk sk-med"></div></td>
                  <td><div class="sk sk-med"></div></td>
                  <td><div class="sk sk-sm"></div></td>
                  <td><div class="sk sk-sm"></div></td>
                  <td class="col-actions"><div class="sk sk-act"></div></td>
                </tr>
              {/each}
            {:else if staffEmpty}
              <tr>
                <td colspan="6" class="empty-cell">
                  <div class="empty-state">
                    <h3>Tidak ada data staf</h3>
                    <p>Tidak ditemukan dokter atau admin yang sesuai dengan filter atau pencarian saat ini.</p>
                  </div>
                </td>
              </tr>
            {:else}
              {#each staffItems as item (item.id)}
                <tr>
                  <td>
                    <div class="cell-stack">
                      <strong>{item.nama}</strong>
                      <span>{item.email}</span>
                      {#if item.noHp}
                        <span class="sub-mini">{item.noHp}</span>
                      {/if}
                    </div>
                  </td>
                  <td>
                    <div class="cell-stack">
                      <span class={`role-pill ${item.peran === 'dokter' ? 'pakar' : 'admin'}`}>
                        {item.peran === 'dokter' ? 'Ahli Pakar' : 'Admin'}
                      </span>
                      {#if item.peran === 'dokter'}
                        <span class="sub-mini">{item.spesialisasi ?? 'Dokter Umum'} · {item.instansi ?? '-'}</span>
                      {/if}
                    </div>
                  </td>
                  <td>
                    {#if item.peran === 'dokter'}
                      <div class="cell-stack">
                        <span class="mono-str">{item.nomorStr ?? '-'}</span>
                        {#if item.statusVerifikasi === 'VERIFIED'}
                          <span class="soft-badge ok">Terverifikasi</span>
                        {:else if item.statusVerifikasi === 'REJECTED'}
                          <span class="soft-badge bad">Ditolak</span>
                        {:else}
                          <span class="soft-badge warn">Menunggu STR</span>
                        {/if}
                      </div>
                    {:else}
                      <span class="muted">Tidak perlu STR</span>
                    {/if}
                  </td>
                  <td>
                    {#if item.peran === 'dokter'}
                      <div class="cell-stack">
                        <span class="contrib-num">{item.versiDisusun} draf · {item.validasiSelesai} validasi</span>
                        {#if item.terakhirAktif}
                          <span class="sub-mini">{formatAuditWibTime(item.terakhirAktif)}</span>
                        {/if}
                      </div>
                    {:else}
                      <span class="muted">-</span>
                    {/if}
                  </td>
                  <td>
                    <div class="cell-stack">
                      {#if item.statusAkun === 'Aktif'}
                        <span class="soft-badge ok">Aktif</span>
                      {:else if item.statusAkun === 'Tertunda'}
                        <span class="soft-badge warn">Tertunda</span>
                      {:else}
                        <span class="soft-badge bad">Nonaktif</span>
                      {/if}
                      {#if item.wajibGantiSandi}
                        <span class="sub-warn">Wajib ganti sandi</span>
                      {/if}
                    </div>
                  </td>
                  <td class="col-actions">
                    {#if item.peran === 'dokter' && item.statusVerifikasi === 'PENDING' && item.statusAkun === 'Tertunda'}
                      <div class="action-group">
                        <button
                          type="button"
                          class="btn-action ok"
                          disabled={busyUserId === item.id}
                          onclick={() => handleApprove(item)}
                        >
                          {busyUserId === item.id ? 'Menyimpan...' : 'Setujui'}
                        </button>
                        <button
                          type="button"
                          class="btn-action bad"
                          disabled={busyUserId === item.id}
                          onclick={() => openConfirm({ kind: 'reject', user: item })}
                        >
                          Tolak
                        </button>
                      </div>
                    {:else if item.statusAkun === 'Aktif'}
                      {#if item.isSelf}
                        <span class="self-tag">Akun Anda</span>
                      {:else}
                        <div class="action-group">
                          {#if item.peran === 'dokter'}
                            <button
                              type="button"
                              class="btn-action neutral"
                              onclick={() => openEditModal(item)}
                            >
                              Ubah
                            </button>
                          {/if}
                          <button
                            type="button"
                            class="btn-action sky"
                            onclick={() => openConfirm({ kind: 'reset-password', user: item })}
                          >
                            Reset Sandi
                          </button>
                          <button
                            type="button"
                            class="btn-action bad"
                            onclick={() => openConfirm({ kind: 'deactivate', user: item })}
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
                            class="btn-action ok"
                            onclick={() => openConfirm({ kind: 'activate', user: item })}
                          >
                            Aktifkan
                          </button>
                        {/if}
                        {#if item.peran === 'dokter'}
                          <button
                            type="button"
                            class="btn-action bad"
                            onclick={() => openConfirm({ kind: 'delete', user: item })}
                          >
                            Hapus
                          </button>
                        {/if}
                      </div>
                    {:else}
                      <span class="muted">Tidak aktif</span>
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
          {#if staffLoading}
            Memuat daftar staf...
          {:else if staffEmpty}
            Menampilkan 0 dari 0 staf
          {:else}
            Menampilkan {staffStart} - {staffEnd} dari {staffTotal} staf
          {/if}
        </span>

        <nav class="pagination" aria-label="Paginasi staf">
          <button type="button" class="page-btn" disabled={staffLoading || staffEmpty || staffPage <= 1} onclick={() => { staffPage -= 1; void loadStaff(staffPage); }}>
            Sebelumnya
          </button>
          {#each staffPages as p (p)}
            <button
              type="button"
              class="page-num"
              class:active={p === staffPage && !staffEmpty}
              disabled={staffLoading || staffEmpty}
              onclick={() => { staffPage = p; void loadStaff(p); }}
            >
              {p}
            </button>
          {/each}
          <button type="button" class="page-btn" disabled={staffLoading || staffEmpty || staffPage >= staffTotalPages} onclick={() => { staffPage += 1; void loadStaff(staffPage); }}>
            Berikutnya
          </button>
        </nav>
      </div>
    </div>
  {:else}
    <!-- Tab Pengguna Aplikasi Android -->
    <div class="privacy-note" role="note">
      <strong>Perlindungan Data Pribadi Pengguna</strong>
      <span>
        Daftar ini hanya menampilkan informasi akun non-medis untuk keperluan dukungan pengguna dan keamanan. Isi jawaban
        gejala maupun hasil skrining individu pasien tidak pernah ditampilkan kepada Admin.
      </span>
    </div>

    <div class="toolbar-row">
      <div class="chip-bar" role="group" aria-label="Filter status pengguna Android">
        {#each ['semua', 'aktif', 'nonaktif'] as st (st)}
          <button
            type="button"
            class="filter-chip"
            class:active={patientStatus === st}
            onclick={() => (patientStatus = st as PatientStatusFilter)}
          >
            {st === 'semua' ? 'Semua' : st === 'aktif' ? 'Aktif' : 'Nonaktif'}
          </button>
        {/each}
      </div>

      <select class="sort-select" aria-label="Urutkan pengguna" bind:value={patientSort}>
        <option value="terbaru">Pendaftaran Terbaru</option>
        <option value="nama_asc">Nama A-Z</option>
        <option value="skrining_desc">Skrining Terbanyak</option>
      </select>
    </div>

    <div class="glass-table-card">
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>Nama &amp; Email</th>
              <th>Profil Ringkas</th>
              <th>Persetujuan Privasi</th>
              <th>Aktivitas Skrining</th>
              <th>Status</th>
              <th class="col-actions">Aksi</th>
            </tr>
          </thead>

          <tbody>
            {#if patientLoading}
              {#each [1, 2, 3, 4] as row (row)}
                <tr aria-hidden="true">
                  <td><div class="sk sk-wide"></div></td>
                  <td><div class="sk sk-med"></div></td>
                  <td><div class="sk sk-sm"></div></td>
                  <td><div class="sk sk-sm"></div></td>
                  <td><div class="sk sk-sm"></div></td>
                  <td class="col-actions"><div class="sk sk-act"></div></td>
                </tr>
              {/each}
            {:else if patientEmpty}
              <tr>
                <td colspan="6" class="empty-cell">
                  <div class="empty-state">
                    <h3>Tidak ada akun pengguna ditemukan</h3>
                    <p>Ubah filter atau kata kunci pencarian untuk melihat akun pengguna Android lainnya.</p>
                  </div>
                </td>
              </tr>
            {:else}
              {#each patientItems as p (p.id)}
                <tr>
                  <td>
                    <div class="cell-stack">
                      <strong>{p.nama}</strong>
                      <span>{p.email}</span>
                      {#if p.noHp}
                        <span class="sub-mini">{p.noHp}</span>
                      {/if}
                    </div>
                  </td>
                  <td>
                    <div class="cell-stack">
                      <span>{p.kelompokUsia}{p.jenisKelamin ? ` · ${p.jenisKelamin}` : ''}</span>
                      <div class="tiny-tags">
                        {#if p.kelompokRentanManual}
                          <span class="tiny-tag warn">Rentan</span>
                        {/if}
                        {#if p.punyaRiwayatAlergi}
                          <span class="tiny-tag sky">Ada catatan alergi</span>
                        {/if}
                      </div>
                    </div>
                  </td>
                  <td>
                    {#if p.disclaimerDisetujui && p.kebijakanPrivasiDisetujui}
                      <span class="soft-badge ok">Lengkap</span>
                    {:else}
                      <span class="soft-badge warn">Sebagian</span>
                    {/if}
                  </td>
                  <td>
                    <div class="cell-stack">
                      <span class="contrib-num">{p.jumlahSkrining} sesi</span>
                      <span class="sub-mini">
                        {p.skriningTerakhirPada ? formatAuditWibTime(p.skriningTerakhirPada) : 'Belum pernah'}
                      </span>
                    </div>
                  </td>
                  <td>
                    {#if p.aktif}
                      <span class="soft-badge ok">Aktif</span>
                    {:else}
                      <span class="soft-badge bad">Nonaktif</span>
                    {/if}
                  </td>
                  <td class="col-actions">
                    {#if p.aktif}
                      <button
                        type="button"
                        class="btn-action bad"
                        onclick={() => openConfirm({ kind: 'patient-deactivate', patient: p })}
                      >
                        Nonaktifkan
                      </button>
                    {:else}
                      <button
                        type="button"
                        class="btn-action ok"
                        onclick={() => openConfirm({ kind: 'patient-activate', patient: p })}
                      >
                        Aktifkan
                      </button>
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
          {#if patientLoading}
            Memuat daftar pengguna Android...
          {:else if patientEmpty}
            Menampilkan 0 dari 0 pengguna
          {:else}
            Menampilkan {patientStart} - {patientEnd} dari {patientTotal} pengguna
          {/if}
        </span>

        <nav class="pagination" aria-label="Paginasi pengguna Android">
          <button type="button" class="page-btn" disabled={patientLoading || patientEmpty || patientPage <= 1} onclick={() => { patientPage -= 1; void loadPatients(patientPage); }}>
            Sebelumnya
          </button>
          {#each patientPages as p (p)}
            <button
              type="button"
              class="page-num"
              class:active={p === patientPage && !patientEmpty}
              disabled={patientLoading || patientEmpty}
              onclick={() => { patientPage = p; void loadPatients(p); }}
            >
              {p}
            </button>
          {/each}
          <button type="button" class="page-btn" disabled={patientLoading || patientEmpty || patientPage >= patientTotalPages} onclick={() => { patientPage += 1; void loadPatients(patientPage); }}>
            Berikutnya
          </button>
        </nav>
      </div>
    </div>
  {/if}
</section>

<!-- Modal Buat Akun Dokter -->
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
          <h3 id="create-pakar-title">Buat Akun Dokter (Ahli Pakar)</h3>
          <p class="modal-sub">
            Dokter wajib mengganti kata sandi sementara saat masuk pertama kali. Pilih status verifikasi awal sesuai kebutuhan.
          </p>
        </div>
        <button type="button" class="modal-x" aria-label="Tutup dialog" disabled={createBusy} onclick={closeCreateModal}>
          &times;
        </button>
      </div>

      {#if createError}
        <div class="toast danger" role="alert"><span>{createError}</span></div>
      {/if}

      <form class="modal-form" novalidate onsubmit={submitCreatePakar}>
        <div class="form-grid">
          <label class="modal-field">
            <span>Nama Lengkap &amp; Gelar *</span>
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

        <div class="form-grid">
          <label class="modal-field">
            <span>Status Verifikasi STR Awal</span>
            <select bind:value={formStatusVerifikasi} disabled={createBusy}>
              <option value="VERIFIED">Langsung Terverifikasi (Siap Pakai)</option>
              <option value="PENDING">Menunggu Persetujuan STR</option>
            </select>
          </label>
          <label class="modal-field">
            <span>Kata Sandi Sementara (Opsional)</span>
            <input
              type="text"
              placeholder="Kosongkan untuk buat otomatis"
              bind:value={formPassword}
              disabled={createBusy}
            />
          </label>
        </div>

        <div class="modal-actions">
          <button type="button" class="btn-glass" disabled={createBusy} onclick={closeCreateModal}>Batal</button>
          <button type="submit" class="btn-primary" disabled={createBusy}>
            {createBusy ? 'Membuat Akun...' : 'Buat Akun Dokter'}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}

<!-- Modal Ubah Data Dokter -->
{#if editTarget}
  <div
    class="modal-overlay"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) closeEditModal();
    }}
  >
    <div class="modal-box wide" role="dialog" aria-modal="true" aria-labelledby="edit-pakar-title">
      <div class="modal-head">
        <div>
          <h3 id="edit-pakar-title">Ubah Data Dokter</h3>
          <p class="modal-sub">Perbarui nama, kontak, nomor STR, spesialisasi, atau instansi praktik dokter.</p>
        </div>
        <button type="button" class="modal-x" aria-label="Tutup dialog" disabled={editBusy} onclick={closeEditModal}>
          &times;
        </button>
      </div>

      {#if editError}
        <div class="toast danger" role="alert"><span>{editError}</span></div>
      {/if}

      <form class="modal-form" novalidate onsubmit={submitEditDoctor}>
        <div class="form-grid">
          <label class="modal-field">
            <span>Nama Lengkap &amp; Gelar *</span>
            <input type="text" bind:value={editNama} disabled={editBusy} />
          </label>
          <label class="modal-field">
            <span>Nomor HP (Opsional)</span>
            <input type="tel" placeholder="081234567890" bind:value={editHp} disabled={editBusy} />
          </label>
          <label class="modal-field">
            <span>Nomor STR *</span>
            <input type="text" bind:value={editStr} disabled={editBusy} />
          </label>
          <label class="modal-field">
            <span>Spesialisasi</span>
            <input type="text" bind:value={editSpesialisasi} disabled={editBusy} />
          </label>
        </div>
        <label class="modal-field">
          <span>Instansi / Fasilitas Kesehatan</span>
          <input type="text" bind:value={editInstansi} disabled={editBusy} />
        </label>
        <div class="modal-actions">
          <button type="button" class="btn-glass" disabled={editBusy} onclick={closeEditModal}>Batal</button>
          <button type="submit" class="btn-primary" disabled={editBusy}>
            {editBusy ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}

<!-- Modal Konfirmasi -->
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
            Aktifkan Kembali Akun Staf
          {:else if confirmModal.kind === 'reset-password'}
            Reset Kata Sandi Staf
          {:else if confirmModal.kind === 'patient-deactivate'}
            Nonaktifkan Pengguna Android
          {:else if confirmModal.kind === 'patient-activate'}
            Aktifkan Pengguna Android
          {:else}
            Hapus Akun Dokter
          {/if}
        </h3>
        <button type="button" class="modal-x" aria-label="Tutup dialog" disabled={modalBusy} onclick={closeConfirm}>
          &times;
        </button>
      </div>

      <p class="modal-desc">
        {#if confirmModal.kind === 'reject'}
          Tolak verifikasi <strong>STR {confirmModal.user.nomorStr ?? '-'}</strong> milik
          <strong>{confirmModal.user.nama}</strong>?
        {:else if confirmModal.kind === 'deactivate'}
          Nonaktifkan akun <strong>{confirmModal.user.nama}</strong>? Sesi aktifnya akan segera dihentikan.
        {:else if confirmModal.kind === 'activate'}
          Aktifkan kembali akun <strong>{confirmModal.user.nama}</strong> agar dapat masuk kembali ke portal?
        {:else if confirmModal.kind === 'reset-password'}
          Sistem akan menerbitkan kata sandi sementara baru untuk <strong>{confirmModal.user.nama}</strong> dan mencabut
          semua sesi aktifnya.
        {:else if confirmModal.kind === 'patient-deactivate'}
          Nonaktifkan akun pengguna Android <strong>{confirmModal.patient.nama}</strong> ({confirmModal.patient.email})?
          Semua sesi aktif di perangkat akan dihentikan.
        {:else if confirmModal.kind === 'patient-activate'}
          Aktifkan kembali akun pengguna Android <strong>{confirmModal.patient.nama}</strong>?
        {:else}
          Hapus permanen akun dokter <strong>{confirmModal.user.nama}</strong> ({confirmModal.user.email})? Tindakan ini
          dicatat ke Log Audit dan tidak dapat dibatalkan.
        {/if}
      </p>

      {#if confirmModal.kind === 'reject' || confirmModal.kind === 'deactivate' || confirmModal.kind === 'patient-deactivate'}
        <label class="modal-field">
          <span>
            {confirmModal.kind === 'patient-deactivate' ? 'Alasan penonaktifan (wajib)' : 'Alasan (opsional)'}
          </span>
          <textarea
            rows="3"
            maxlength="300"
            placeholder={confirmModal.kind === 'reject'
              ? 'Contoh: Nomor STR tidak sesuai atau sudah kedaluwarsa'
              : 'Contoh: Permintaan penangguhan sementara atau pelanggaran penggunaan'}
            bind:value={modalReason}
            disabled={modalBusy}
          ></textarea>
        </label>
      {/if}

      <div class="modal-actions">
        <button type="button" class="btn-glass" disabled={modalBusy} onclick={closeConfirm}>Batal</button>
        {#if confirmModal.kind === 'activate' || confirmModal.kind === 'reset-password' || confirmModal.kind === 'patient-activate'}
          <button type="button" class="btn-primary" disabled={modalBusy} onclick={submitConfirm}>
            {modalBusy
              ? 'Memproses...'
              : confirmModal.kind === 'reset-password'
                ? 'Reset Kata Sandi'
                : 'Aktifkan Kembali'}
          </button>
        {:else}
          <button type="button" class="btn-danger" disabled={modalBusy} onclick={submitConfirm}>
            {modalBusy
              ? 'Memproses...'
              : confirmModal.kind === 'reject'
                ? 'Tolak STR'
                : confirmModal.kind === 'delete'
                  ? 'Hapus Akun'
                  : 'Nonaktifkan'}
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
    gap: 1.05rem;
  }

  .section-top {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .section-copy h2 {
    margin: 0 0 0.2rem;
    font-size: 1.25rem;
    font-weight: 800;
    letter-spacing: -0.025em;
  }

  .section-copy p {
    margin: 0;
    font-size: 0.85rem;
    color: var(--screna-text-secondary);
  }

  .mini-stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.85rem;
  }

  .glass-stat {
    background: var(--screna-glass-card);
    backdrop-filter: saturate(1.8) blur(16px);
    -webkit-backdrop-filter: saturate(1.8) blur(16px);
    border: 1px solid var(--screna-glass-border);
    box-shadow: var(--screna-glass-specular), var(--screna-shadow-sm);
    border-radius: 18px;
    padding: 0.95rem 1.15rem;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }

  .glass-stat span {
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
  }

  .glass-stat strong {
    font-size: 1.55rem;
    font-weight: 800;
    letter-spacing: -0.03em;
    font-variant-numeric: tabular-nums;
  }

  .glass-stat strong.warn {
    color: var(--t2-teks);
  }

  .seg-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.75rem;
  }

  .segmented {
    display: inline-flex;
    padding: 4px;
    border-radius: 999px;
    background: var(--screna-glass-strong);
    border: 1px solid var(--screna-glass-border);
    box-shadow: var(--screna-glass-specular);
  }

  .segmented button {
    border: none;
    background: transparent;
    color: var(--screna-text-secondary);
    border-radius: 999px;
    padding: 0.5rem 1.1rem;
    font: 700 0.82rem/1 var(--screna-font);
    cursor: pointer;
    transition: background-color 0.15s ease, color 0.15s ease;
  }

  .segmented button.active {
    background: var(--screna-primary-gradient);
    color: #ffffff;
    box-shadow: 0 4px 12px rgba(14, 165, 233, 0.25);
  }

  .toolbar-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .chip-bar {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
  }

  .filter-chip {
    min-height: 35px;
    padding: 0.38rem 0.9rem;
    border-radius: 999px;
    border: 1px solid var(--screna-glass-border);
    background: var(--screna-glass-strong);
    color: var(--screna-text-secondary);
    font: 600 0.79rem/1 var(--screna-font);
    cursor: pointer;
  }

  .filter-chip.active {
    background: var(--screna-accent-bg);
    border-color: var(--screna-accent-border);
    color: var(--nila-gelap);
    font-weight: 700;
  }

  .sort-select {
    min-height: 36px;
    padding: 0.35rem 0.9rem;
    border-radius: 999px;
    border: 1px solid var(--screna-glass-border);
    background: var(--screna-glass-strong);
    color: var(--screna-text);
    font: 600 0.8rem var(--screna-font);
  }

  .privacy-note {
    display: flex;
    flex-direction: column;
    gap: 0.16rem;
    padding: 0.9rem 1.15rem;
    border-radius: 18px;
    background: var(--screna-accent-soft);
    border: 1px solid var(--screna-accent-border);
    font-size: 0.81rem;
    color: var(--screna-text-secondary);
  }

  .privacy-note strong {
    color: var(--nila-gelap);
    font-size: 0.83rem;
  }

  .glass-cred {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
    padding: 1rem 1.2rem;
    border-radius: 20px;
    background: var(--screna-accent-bg);
    border: 1px solid var(--screna-accent-border);
  }

  .cred-copy {
    display: flex;
    flex-direction: column;
    gap: 0.42rem;
  }

  .cred-kicker {
    font-size: 0.74rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--nila-gelap);
  }

  .cred-copy p {
    margin: 0;
    font-size: 0.83rem;
    color: var(--screna-text);
  }

  .cred-row {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
  }

  .cred-row code {
    padding: 0.36rem 0.75rem;
    border-radius: 10px;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    font-family: var(--font-mono);
    font-size: 0.92rem;
    font-weight: 700;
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

  .close-x {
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

  .data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
  }

  .data-table thead th {
    background: var(--screna-surface-2);
    color: var(--screna-text-secondary);
    font-size: 0.72rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    padding: 0.85rem 1.05rem;
    border-bottom: 1px solid var(--screna-border);
    white-space: nowrap;
    text-align: left;
  }

  .data-table tbody td {
    padding: 0.88rem 1.05rem;
    border-bottom: 1px solid var(--garis-lembut);
    vertical-align: middle;
  }

  .data-table tbody tr:last-child td {
    border-bottom: none;
  }

  .col-actions {
    text-align: right !important;
    white-space: nowrap;
  }

  .sort-btn {
    border: none;
    background: none;
    padding: 0;
    color: inherit;
    font: inherit;
    text-transform: inherit;
    letter-spacing: inherit;
    cursor: pointer;
  }

  .cell-stack {
    display: flex;
    flex-direction: column;
    gap: 0.16rem;
    align-items: flex-start;
  }

  .cell-stack strong {
    color: var(--screna-text);
    font-size: 0.86rem;
  }

  .cell-stack span {
    color: var(--screna-text-secondary);
    font-size: 0.78rem;
  }

  .sub-mini {
    font-size: 0.72rem !important;
  }

  .sub-warn {
    font-size: 0.7rem !important;
    font-weight: 700;
    color: var(--t2-teks) !important;
  }

  .mono-str {
    font-family: var(--font-mono);
    font-size: 0.76rem !important;
    font-weight: 600;
    color: var(--screna-text) !important;
  }

  .contrib-num {
    font-weight: 700;
    color: var(--screna-text) !important;
    font-size: 0.79rem !important;
  }

  .muted {
    font-size: 0.78rem;
    color: var(--screna-text-secondary);
  }

  .role-pill,
  .soft-badge,
  .tiny-tag {
    display: inline-flex;
    align-items: center;
    padding: 0.18rem 0.6rem;
    border-radius: 999px;
    font-size: 0.71rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .role-pill.pakar,
  .tiny-tag.sky {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .role-pill.admin {
    background: var(--screna-surface-2);
    color: var(--screna-text);
    border: 1px solid var(--screna-border);
  }

  .soft-badge.ok {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .soft-badge.warn,
  .tiny-tag.warn {
    background: var(--t2-latar);
    color: var(--t2-teks);
  }

  .soft-badge.bad {
    background: var(--t1-latar);
    color: var(--t1-teks);
  }

  .tiny-tags {
    display: flex;
    gap: 0.3rem;
    flex-wrap: wrap;
    margin-top: 0.1rem;
  }

  .action-group {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    justify-content: flex-end;
  }

  .btn-action {
    min-height: 32px;
    padding: 0.32rem 0.78rem;
    border-radius: 999px;
    border: 1px solid transparent;
    font: 700 0.75rem/1 var(--screna-font);
    cursor: pointer;
    white-space: nowrap;
  }

  .btn-action.ok {
    background: var(--t3-latar);
    border-color: var(--t3-garis);
    color: var(--t3-teks);
  }

  .btn-action.sky {
    background: var(--screna-accent-bg);
    border-color: var(--screna-accent-border);
    color: var(--nila-gelap);
  }

  .btn-action.neutral {
    background: var(--screna-surface-2);
    border-color: var(--screna-border);
    color: var(--screna-text);
  }

  .btn-action.bad {
    background: var(--t1-latar);
    border-color: var(--t1-garis);
    color: var(--t1-teks);
  }

  .self-tag {
    font-size: 0.74rem;
    font-weight: 700;
    color: var(--screna-text-secondary);
  }

  .btn-primary,
  .btn-glass,
  .btn-danger {
    min-height: 40px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.42rem;
    padding: 0.5rem 1.12rem;
    border-radius: 999px;
    font: 700 0.83rem/1 var(--screna-font);
    cursor: pointer;
    white-space: nowrap;
  }

  .btn-primary {
    border: none;
    background: var(--screna-primary-gradient);
    color: #ffffff;
    box-shadow: 0 8px 18px rgba(14, 165, 233, 0.24);
  }

  .btn-primary svg {
    width: 17px;
    height: 17px;
  }

  .btn-glass {
    border: 1px solid var(--screna-glass-border);
    background: var(--screna-glass-strong);
    color: var(--screna-text);
  }

  .btn-glass.sm {
    min-height: 34px;
    padding: 0.34rem 0.85rem;
    font-size: 0.76rem;
  }

  .btn-danger {
    border: none;
    background: var(--t1);
    color: #ffffff;
  }

  .empty-cell {
    padding: 2.4rem 1.5rem !important;
    text-align: center;
  }

  .empty-state h3 {
    margin: 0 0 0.3rem;
    font-size: 0.98rem;
  }

  .empty-state p {
    margin: 0;
    font-size: 0.84rem;
    color: var(--screna-text-secondary);
  }

  .table-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1rem;
    flex-wrap: wrap;
    padding: 0.85rem 1.1rem;
    border-top: 1px solid var(--garis-lembut);
    background: var(--screna-surface-2);
  }

  .table-count {
    font-size: 0.8rem;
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
    z-index: 60;
    background: rgba(15, 23, 42, 0.42);
    backdrop-filter: blur(6px);
    display: grid;
    place-items: center;
    padding: 1rem;
  }

  .modal-box {
    width: 100%;
    max-width: 480px;
    max-height: 92vh;
    overflow-y: auto;
    background: var(--screna-surface);
    border: 1px solid var(--screna-glass-border);
    border-radius: 24px;
    padding: 1.4rem 1.5rem;
    box-shadow: var(--screna-shadow-lg);
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .modal-box.wide {
    max-width: 640px;
  }

  .modal-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .modal-head h3 {
    margin: 0;
    font-size: 1.12rem;
    font-weight: 800;
  }

  .modal-sub {
    margin: 0.25rem 0 0;
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
  }

  .modal-x {
    border: none;
    background: var(--screna-surface-2);
    color: var(--screna-text);
    width: 32px;
    height: 32px;
    border-radius: 999px;
    font-size: 1.2rem;
    cursor: pointer;
    flex-shrink: 0;
  }

  .modal-desc {
    margin: 0;
    font-size: 0.86rem;
    color: var(--screna-text-secondary);
    line-height: 1.5;
  }

  .modal-form {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .form-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.8rem;
  }

  .modal-field {
    display: flex;
    flex-direction: column;
    gap: 0.32rem;
  }

  .modal-field span {
    font-size: 0.76rem;
    font-weight: 700;
    color: var(--screna-text-secondary);
  }

  .modal-field input,
  .modal-field select,
  .modal-field textarea {
    width: 100%;
    padding: 0.58rem 0.85rem;
    border-radius: 13px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface-2);
    color: var(--screna-text);
    font: 500 0.85rem/1.35 var(--screna-font);
  }

  .modal-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.6rem;
    padding-top: 0.25rem;
  }

  .sk {
    height: 14px;
    border-radius: 6px;
    background: var(--screna-surface-2);
  }

  .sk-wide { width: 170px; }
  .sk-med { width: 115px; }
  .sk-sm { width: 72px; }
  .sk-act { width: 95px; margin-left: auto; }

  @media (max-width: 960px) {
    .mini-stats {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .form-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
