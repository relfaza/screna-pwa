<script lang="ts">
  import { onMount } from 'svelte';
  import type { AuditEntry } from '../../shared/api';
  import { api } from '../lib/api';
  import { clearLastAdminAudit, readLastAdminAudit, type AdminLoginAudit } from '../lib/adminAuth';
  import { formatDateTime } from '../lib/format';
  import { go } from '../lib/router.svelte';
  import { clearAuth, session } from '../lib/session.svelte';

  let audit = $state<AdminLoginAudit | null>(readLastAdminAudit());

  onMount(async () => {
    if (audit) return;
    try {
      const entries = await api.get<AuditEntry[]>('/api/admin/audit?limit=10');
      const latest = entries.find((item) => item.aksi === 'Login Admin' && item.entitas === 'Sistem');
      if (latest) {
        audit = {
          pelaku: latest.userName ?? session.user?.nama ?? 'Admin',
          aksi: 'Login Admin',
          entitas: 'Sistem',
          waktu: latest.waktu,
        };
      }
    } catch {
      // Abaikan bila gagal memuat ringkasan audit tambahan.
    }
  });

  function handleLogout() {
    clearAuth();
    clearLastAdminAudit();
    go('/admin/login');
  }
</script>

<svelte:head>
  <title>Dasbor Admin — Screna Admin Portal</title>
</svelte:head>

<div class="placeholder-shell">
  <header class="portal-bar">
    <div class="portal-bar-inner">
      <div class="brand-row">
        <div class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect width="32" height="32" rx="9" fill="#0E7C7B" />
            <path d="M16 7.5V24.5M7.5 16H24.5" stroke="#FFFFFF" stroke-width="2.75" stroke-linecap="round" />
            <circle cx="23" cy="9" r="2.25" fill="#9CE3DF" />
          </svg>
        </div>
        <div>
          <span class="brand-name">Screna</span>
          <span class="brand-sub">Panel Administrasi</span>
        </div>
      </div>

      <button type="button" class="logout-btn" onclick={handleLogout}>Keluar</button>
    </div>
  </header>

  <div class="placeholder-main">
    <section class="status-card" aria-labelledby="dasbor-placeholder-title">
      <div class="status-pill">Sesi Admin Aktif</div>
      <h1 id="dasbor-placeholder-title">Dasbor Admin — Berhasil Login</h1>
      <p class="lead">
        Halaman ini merupakan tujuan sementara untuk verifikasi alur autentikasi dan pencatatan sesi Admin pada Tahap 1.
      </p>

      {#if session.user}
        <dl class="meta-grid">
          <div>
            <dt>Pelaku / Admin</dt>
            <dd>{session.user.nama}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{session.user.email}</dd>
          </div>
          <div>
            <dt>Nomor HP</dt>
            <dd>{session.user.noHp ?? '-'}</dd>
          </div>
          <div>
            <dt>Peran</dt>
            <dd>Admin</dd>
          </div>
        </dl>
      {/if}

      {#if audit}
        <div class="audit-box">
          <h2>Catatan log_audit</h2>
          <p>
            <strong>Pelaku:</strong> {audit.pelaku} &middot;
            <strong>Aksi:</strong> {audit.aksi} &middot;
            <strong>Entitas:</strong> {audit.entitas} &middot;
            <strong>Waktu:</strong> {formatDateTime(audit.waktu)}
          </p>
        </div>
      {/if}

      <div class="actions">
        <button type="button" class="logout-primary" onclick={handleLogout}>Keluar dari Sesi Admin</button>
      </div>
    </section>
  </div>

  <footer class="portal-footer">
    <p>Hasil skrining bukan diagnosis medis. &middot; <strong>Screna Admin Portal</strong></p>
  </footer>
</div>

<style>
  .placeholder-shell {
    --screna-primary: #0e7c7b;
    --screna-primary-hover: #0b6362;
    --screna-accent-bg: #e6f4f3;
    --screna-page-bg: #f5f7fa;
    --screna-surface: #ffffff;
    --screna-text: #1f2933;
    --screna-text-secondary: #616e7c;
    --screna-border: #dce3ea;
    --screna-font: 'Inter', 'Poppins', var(--font);

    min-height: 100vh;
    background: var(--screna-page-bg);
    color: var(--screna-text);
    font-family: var(--screna-font);
    display: flex;
    flex-direction: column;
  }

  .portal-bar {
    background: var(--screna-surface);
    border-bottom: 1px solid #e4e9ef;
  }

  .portal-bar-inner {
    max-width: 960px;
    margin: 0 auto;
    padding: 0.85rem 1.25rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .brand-row {
    display: flex;
    align-items: center;
    gap: 0.65rem;
  }

  .brand-mark {
    width: 34px;
    height: 34px;
    border-radius: 9px;
    background: var(--screna-accent-bg);
    display: grid;
    place-items: center;
    padding: 3px;
  }

  .brand-mark svg {
    width: 28px;
    height: 28px;
    display: block;
  }

  .brand-name {
    display: block;
    font-weight: 800;
    font-size: 1.05rem;
    line-height: 1.1;
    color: var(--screna-text);
  }

  .brand-sub {
    display: block;
    font-size: 0.78rem;
    color: var(--screna-text-secondary);
  }

  .logout-btn {
    border: 1.5px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
    border-radius: 9px;
    padding: 0.5rem 1rem;
    font: 600 0.88rem/1 var(--screna-font);
    cursor: pointer;
    transition:
      background-color 0.15s ease,
      border-color 0.15s ease,
      color 0.15s ease;
  }

  .logout-btn:hover {
    background: var(--screna-accent-bg);
    border-color: var(--screna-primary);
    color: var(--screna-primary);
  }

  .placeholder-main {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 2rem 1.25rem;
  }

  .status-card {
    width: 100%;
    max-width: 600px;
    background: var(--screna-surface);
    border: 1px solid #e4e9ef;
    border-radius: 16px;
    padding: 2rem;
    box-shadow: 0 10px 28px rgba(31, 41, 51, 0.05);
  }

  .status-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.28rem 0.7rem;
    border-radius: 999px;
    background: var(--screna-accent-bg);
    color: var(--screna-primary);
    font-size: 0.78rem;
    font-weight: 700;
    margin-bottom: 0.9rem;
  }

  .status-card h1 {
    margin: 0 0 0.5rem;
    font-size: 1.55rem;
    font-weight: 700;
    color: var(--screna-text);
    font-family: var(--screna-font);
  }

  .lead {
    margin: 0 0 1.4rem;
    font-size: 0.94rem;
    color: var(--screna-text-secondary);
    line-height: 1.55;
  }

  .meta-grid {
    margin: 0 0 1.25rem;
    padding: 1rem 1.15rem;
    background: #f9fbfc;
    border: 1px solid #e7edf2;
    border-radius: 12px;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 0.85rem 1.25rem;
  }

  .meta-grid dt {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
    margin-bottom: 0.15rem;
  }

  .meta-grid dd {
    margin: 0;
    font-size: 0.94rem;
    font-weight: 600;
    color: var(--screna-text);
  }

  .audit-box {
    padding: 0.95rem 1.1rem;
    border-radius: 12px;
    background: var(--screna-accent-bg);
    border: 1px solid #c5e6e4;
    margin-bottom: 1.5rem;
  }

  .audit-box h2 {
    margin: 0 0 0.3rem;
    font-size: 0.84rem;
    font-weight: 700;
    color: var(--screna-primary);
    text-transform: uppercase;
    letter-spacing: 0.03em;
    font-family: var(--screna-font);
  }

  .audit-box p {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.5;
    color: var(--screna-text);
    max-width: none;
  }

  .actions {
    display: flex;
    justify-content: flex-start;
  }

  .logout-primary {
    border: none;
    border-radius: 10px;
    background: var(--screna-primary);
    color: #ffffff;
    padding: 0.75rem 1.25rem;
    font: 600 0.92rem/1 var(--screna-font);
    cursor: pointer;
    transition: background-color 0.15s ease;
  }

  .logout-primary:hover {
    background: var(--screna-primary-hover);
  }

  .portal-footer {
    text-align: center;
    padding: 1.1rem 1.25rem;
    border-top: 1px solid #e4e9ef;
    background: var(--screna-surface);
  }

  .portal-footer p {
    margin: 0 auto;
    font-size: 0.84rem;
    color: var(--screna-text-secondary);
  }
</style>
