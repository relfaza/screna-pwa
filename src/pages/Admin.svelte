<script lang="ts">
  import { onMount } from 'svelte';
  import type { AdminDoctorItem, AdminStats, AuditEntry } from '../../shared/api';
  import { api, errorMessage } from '../lib/api';
  import { formatDateTime } from '../lib/format';

  type Tab = 'ringkasan' | 'dokter' | 'audit';
  let tab = $state<Tab>('ringkasan');
  let stats = $state<AdminStats | null>(null);
  let doctors = $state<AdminDoctorItem[] | null>(null);
  let audit = $state<AuditEntry[] | null>(null);
  let auditFilter = $state('');
  let error = $state<string | null>(null);
  let rejectReason = $state<Record<number, string>>({});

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
    await Promise.all([loadStats(), loadDoctors()]);
  }));

  function selectTab(t: Tab) {
    tab = t;
    if (t === 'audit' && !audit) void safe(loadAudit);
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
    <a class="btn secondary" href="#/kb">Kelola basis pengetahuan</a>
  </div>

  <div class="tabs" role="tablist">
    <button role="tab" aria-selected={tab === 'ringkasan'} class:active={tab === 'ringkasan'} onclick={() => selectTab('ringkasan')}>Ringkasan</button>
    <button role="tab" aria-selected={tab === 'dokter'} class:active={tab === 'dokter'} onclick={() => selectTab('dokter')}>
      Verifikasi dokter {#if stats?.pendingDoctors}<span class="badge amber">{stats.pendingDoctors}</span>{/if}
    </button>
    <button role="tab" aria-selected={tab === 'audit'} class:active={tab === 'audit'} onclick={() => selectTab('audit')}>Log audit</button>
  </div>

  {#if error}<div class="alert danger">{error}</div>{/if}

  {#if tab === 'ringkasan'}
    {#if !stats}
      <div class="spinner"></div>
    {:else}
      <div class="grid">
        <div class="card stat"><span class="value">{stats.totalScreenings}</span><span class="label">Total skrining tersimpan</span></div>
        <div class="card stat"><span class="value" style="color:var(--danger)">{stats.redFlagScreenings}</span><span class="label">Terdeteksi red flag</span></div>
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
      <input type="text" class="grow" style="max-width:280px" placeholder="Filter aksi, mis. BERBAGI, KB_, LOGIN" bind:value={auditFilter} />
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
