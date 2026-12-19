<script lang="ts">
  import { onMount } from 'svelte';
  import type { AdminDoctorItem, AdminStats, AdminUserItem, AuditEntry, KbVersionMeta } from '../../shared/api';
  import { STATUS_LABEL } from '../lib/kbLabels';
  import { api, errorMessage } from '../lib/api';
  import { formatDateTime } from '../lib/format';

  type Tab = 'ringkasan' | 'akun' | 'dokter' | 'audit';
  let tab = $state<Tab>('ringkasan');
  let stats = $state<AdminStats | null>(null);
  let doctors = $state<AdminDoctorItem[] | null>(null);
  let audit = $state<AuditEntry[] | null>(null);
  let auditFilter = $state('');
  let error = $state<string | null>(null);
  let rejectReason = $state<Record<number, string>>({});
  let versions = $state<KbVersionMeta[] | null>(null);
  let users = $state<AdminUserItem[] | null>(null);
  let userRole = $state('');
  let userQuery = $state('');
  let disableReason = $state<Record<number, string>>({});
  let confirming = $state<number | null>(null);
  let accountNotice = $state<string | null>(null);

  const awaiting = $derived((versions ?? []).find((v) => v.status === 'DRAFT' || v.status === 'VALIDATED') ?? null);

  async function loadVersions() {
    versions = await api.get<KbVersionMeta[]>('/api/kb-admin/versions');
  }
  async function loadUsers() {
    const qs = new URLSearchParams();
    if (userRole) qs.set('peran', userRole);
    if (userQuery.trim()) qs.set('q', userQuery.trim());
    users = await api.get<AdminUserItem[]>(`/api/admin/users?${qs}`);
  }
  async function setActive(u: AdminUserItem, aktif: boolean) {
    accountNotice = null;
    await safe(async () => {
      await api.post(`/api/admin/users/${u.id}/status`, { aktif, alasan: disableReason[u.id] ?? '' });
      accountNotice = aktif
        ? `Akun ${u.nama} diaktifkan kembali.`
        : `Akun ${u.nama} dinonaktifkan dan langsung keluar dari web maupun aplikasi.`;
      confirming = null;
      await loadUsers();
    });
  }

  async function loadStats() {
    stats = await api.get<AdminStats>('/api/admin/stats');
  }
  async function loadDoctors() {
    doctors = await api.get<AdminDoctorItem[]>('/api/admin/doctors');
  }
  async function loadAudit() {
    const q = auditFilter.trim() ? `&aksi=${encodeURIComponent(auditFilter.trim())}` : '';
    audit = await api.get<AuditEntry[]>(`/api/admin/audit?limit=200${q}`);
  }

  async function safe(fn: () => Promise<void>) {
    error = null;
    try {
      await fn();
    } catch (e) {
      error = errorMessage(e);
    }
  }

  onMount(() => safe(async () => {
    await Promise.all([loadStats(), loadDoctors(), loadVersions()]);
  }));

  function selectTab(t: Tab) {
    tab = t;
    if (t === 'audit' && !audit) void safe(loadAudit);
    if (t === 'akun' && !users) void safe(loadUsers);
  }

  async function verify(d: AdminDoctorItem, status: 'VERIFIED' | 'REJECTED') {
    await safe(async () => {
      await api.post(`/api/admin/doctors/${d.userId}/verify`, { status, catatan: rejectReason[d.userId] ?? '' });
      await Promise.all([loadDoctors(), loadStats()]);
    });
  }

  const triageMeta = [
    { code: 'T1', label: 'T1 Gawat Darurat', color: '#C62828' },
    { code: 'T2', label: 'T2 Konsultasi Dokter', color: '#E08E0B' },
    { code: 'T3', label: 'T3 Perawatan Mandiri', color: '#2E7D32' },
  ];
  const maxTriage = $derived(Math.max(1, ...Object.values(stats?.triageDistribution ?? {})));
  const maxDisease = $derived(Math.max(1, ...(stats?.diseaseDistribution ?? []).map((d) => d.count)));
  const verifClass: Record<string, string> = { VERIFIED: 'green', PENDING: 'amber', REJECTED: 'red' };
</script>

<div class="container stack">
  <div class="row between">
    <h1 style="margin:0">Dasbor admin</h1>
    <a class="btn secondary" href="#/kb">Basis pengetahuan</a>
  </div>

  {#if awaiting}
    <div class="alert {awaiting.status === 'VALIDATED' ? 'warn' : 'info'} row between">
      <span>
        Draf <strong>v{awaiting.versi}</strong> berstatus {STATUS_LABEL[awaiting.status].toLowerCase()}.
        {awaiting.status === 'VALIDATED'
          ? 'Sudah divalidasi pakar dan siap Anda tinjau lalu terbitkan.'
          : 'Masih disusun atau menunggu validasi pakar.'}
      </span>
      <a class="btn sm" href="#/kb/{awaiting.versi}">{awaiting.status === 'VALIDATED' ? 'Tinjau & terbitkan' : 'Lihat draf'}</a>
    </div>
  {/if}

  <div class="tabs" role="tablist">
    <button role="tab" aria-selected={tab === 'ringkasan'} class:active={tab === 'ringkasan'} onclick={() => selectTab('ringkasan')}>Ringkasan</button>
    <button role="tab" aria-selected={tab === 'akun'} class:active={tab === 'akun'} onclick={() => selectTab('akun')}>Akun</button>
    <button role="tab" aria-selected={tab === 'dokter'} class:active={tab === 'dokter'} onclick={() => selectTab('dokter')}>
      Verifikasi pakar {#if stats?.pendingDoctors}<span class="badge amber">{stats.pendingDoctors}</span>{/if}
    </button>
    <button role="tab" aria-selected={tab === 'audit'} class:active={tab === 'audit'} onclick={() => selectTab('audit')}>Log audit</button>
  </div>

  {#if error}<div class="alert danger">{error}</div>{/if}

  {#if tab === 'ringkasan'}
    {#if !stats}
      <div class="spinner"></div>
    {:else}
      <div class="grid">
        <div class="card stat"><span class="value">{stats.totalScreenings}</span><span class="label">Skrining tersimpan (aplikasi)</span></div>
        <div class="card stat"><span class="value" style="color:var(--danger)">{stats.redFlagScreenings}</span><span class="label">Terdeteksi tanda bahaya</span></div>
        <div class="card stat"><span class="value">{stats.averageDurationSeconds} dtk</span><span class="label">Rata-rata durasi skrining</span></div>
        <div class="card stat"><span class="value">{stats.activeShares}</span><span class="label">Tautan berbagi aktif</span></div>
        <div class="card stat"><span class="value">{stats.users.pasien} / {stats.users.dokter}</span><span class="label">Pasien / dokter terdaftar</span></div>
        <div class="card stat"><span class="value">v{stats.publishedKbVersion}</span><span class="label">KB aktif · DB {stats.dbMode === 'postgres' ? 'PostgreSQL' : 'PGlite'}</span></div>
      </div>

      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
        <section class="card flat stack tight">
          <h3>Distribusi triase</h3>
          {#each triageMeta as t (t.code)}
            {@const n = stats.triageDistribution[t.code] ?? 0}
            <div class="bar">
              <span>{t.label}</span>
              <span class="track"><span class="fill" style="display:block;width:{(n / maxTriage) * 100}%;background:{t.color}"></span></span>
              <strong>{n}</strong>
            </div>
          {/each}
        </section>
        <section class="card flat stack tight">
          <h3>Dugaan utama</h3>
          {#each stats.diseaseDistribution as d (d.code)}
            <div class="bar">
              <span title={d.name}>{d.name.split(' (')[0]}</span>
              <span class="track"><span class="fill" style="display:block;width:{(d.count / maxDisease) * 100}%;background:var(--primary)"></span></span>
              <strong>{d.count}</strong>
            </div>
          {/each}
        </section>
      </div>
    {/if}
  {:else if tab === 'akun'}
    <form class="row" onsubmit={(e) => { e.preventDefault(); void safe(loadUsers); }}>
      <select bind:value={userRole} style="width:auto" aria-label="Saring peran">
        <option value="">Semua peran</option>
        <option value="pasien">Pasien</option>
        <option value="dokter">Pakar (dokter)</option>
        <option value="admin">Admin</option>
      </select>
      <input type="search" class="grow" style="max-width:300px" placeholder="Cari nama atau email" bind:value={userQuery} aria-label="Cari akun" />
      <button class="btn sm">Cari</button>
    </form>
    {#if accountNotice}<div class="alert ok" role="status">{accountNotice}</div>{/if}
    {#if !users}
      <div class="spinner" role="status" aria-label="Memuat"></div>
    {:else if users.length === 0}
      <div class="card center muted">Tidak ada akun yang cocok.</div>
    {:else}
      <div class="card flat table-wrap">
        <table>
          <thead><tr><th>Nama</th><th>Peran</th><th>Status</th><th>Terdaftar</th><th><span class="visually-hidden">Aksi</span></th></tr></thead>
          <tbody>
            {#each users as u (u.id)}
              <tr>
                <td><strong>{u.nama}</strong><div class="small muted">{u.email}</div></td>
                <td class="small">
                  {u.peran === 'dokter' ? 'Pakar' : u.peran === 'pasien' ? 'Pasien' : 'Admin'}
                  {#if u.peran === 'dokter'}<br /><span class="muted">{u.statusVerifikasi === 'VERIFIED' ? 'STR terverifikasi' : u.statusVerifikasi === 'REJECTED' ? 'STR ditolak' : 'menunggu verifikasi'}</span>{/if}
                  {#if u.peran === 'pasien'}<br /><span class="muted">{u.jumlahSkrining} skrining</span>{/if}
                </td>
                <td>
                  <span class="badge {u.aktif ? 'green' : 'red'}">{u.aktif ? 'Aktif' : 'Nonaktif'}</span>
                  {#if !u.aktif && u.alasanNonaktif}<div class="small muted">{u.alasanNonaktif}</div>{/if}
                </td>
                <td class="small">{formatDateTime(u.createdAt)}</td>
                <td>
                  {#if u.peran !== 'admin'}
                    {#if !u.aktif}
                      <button class="btn sm secondary" onclick={() => setActive(u, true)}>Aktifkan</button>
                    {:else if confirming === u.id}
                      <form class="acts" onsubmit={(e) => { e.preventDefault(); void setActive(u, false); }}>
                        <input type="text" required placeholder="Alasan penonaktifan" bind:value={disableReason[u.id]} aria-label="Alasan menonaktifkan {u.nama}" />
                        <button class="btn sm danger" disabled={!disableReason[u.id]?.trim()}>Nonaktifkan</button>
                        <button type="button" class="btn sm ghost" onclick={() => (confirming = null)}>Batal</button>
                      </form>
                    {:else}
                      <button class="btn sm ghost" onclick={() => (confirming = u.id)}>Nonaktifkan…</button>
                    {/if}
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {:else if tab === 'dokter'}
    {#if !doctors}
      <div class="spinner"></div>
    {:else if doctors.length === 0}
      <div class="card center muted">Belum ada dokter terdaftar.</div>
    {:else}
      <div class="stack tight">
        {#each doctors as d (d.userId)}
          <div class="card flat stack tight">
            <div class="row between">
              <strong>{d.nama}</strong>
              <span class="badge {verifClass[d.status]}">{d.status}</span>
            </div>
            <span class="small muted">
              STR <code>{d.nomorStr}</code> · {d.spesialisasi} · {d.instansi} · {d.email}{d.noHp ? ` · ${d.noHp}` : ''} ·
              daftar {formatDateTime(d.registeredAt)}
            </span>
            {#if d.catatan}<span class="small">Catatan: {d.catatan}</span>{/if}
            {#if d.status !== 'VERIFIED'}
              <div class="row">
                <button class="btn sm" onclick={() => verify(d, 'VERIFIED')}>Verifikasi STR</button>
                {#if d.status === 'PENDING'}
                  <input type="text" class="grow" style="max-width:320px" placeholder="Alasan penolakan" bind:value={rejectReason[d.userId]} />
                  <button class="btn sm danger" disabled={!rejectReason[d.userId]?.trim()} onclick={() => verify(d, 'REJECTED')}>Tolak</button>
                {/if}
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  {:else}
    <form class="row" onsubmit={(e) => { e.preventDefault(); void safe(loadAudit); }}>
      <input type="text" class="grow" style="max-width:280px" placeholder="Saring aksi, mis. KB_, AKUN_, BERBAGI, LOGIN" aria-label="Saring aksi audit" bind:value={auditFilter} />
      <button class="btn sm">Terapkan</button>
    </form>
    {#if !audit}
      <div class="spinner"></div>
    {:else}
      <div class="card flat table-wrap">
        <table>
          <thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Entitas</th><th>Detail</th></tr></thead>
          <tbody>
            {#each audit as a (a.id)}
              <tr>
                <td class="small">{formatDateTime(a.waktu)}</td>
                <td class="small">{a.userName ?? '-'}<br /><span class="muted">{a.peran ?? ''}</span></td>
                <td><span class="badge gray">{a.aksi}</span></td>
                <td class="small">{a.entitas}{a.entitasId ? ` #${a.entitasId}` : ''}</td>
                <td class="small">{a.detail}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {/if}
</div>

<style>
  .acts {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .acts input {
    width: 12rem;
    min-height: 38px;
  }
</style>
