<script lang="ts">
  import { recordPakarLogoutAudit } from '../lib/pakarAuth';
  import { go } from '../lib/router.svelte';
  import { clearAuth, session } from '../lib/session.svelte';

  let loggingOut = $state(false);

  $effect(() => {
    if (!session.ready) return;
    if (!session.user || session.user.peran !== 'dokter' || session.user.statusVerifikasi !== 'VERIFIED') {
      clearAuth();
      go('/');
    }
  });

  async function handleLogout() {
    if (loggingOut) return;
    loggingOut = true;
    try {
      await recordPakarLogoutAudit();
    } finally {
      clearAuth();
      loggingOut = false;
      go('/');
    }
  }
</script>

<svelte:head>
  <title>Dasbor Pakar — Screna Pakar Portal</title>
</svelte:head>

<div class="pakar-dashboard-shell">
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
          <span class="brand-sub">Panel Pakar Klinis</span>
        </div>
      </div>

      <button type="button" class="logout-btn" disabled={loggingOut} onclick={handleLogout}>
        {loggingOut ? 'Keluar...' : 'Keluar'}
      </button>
    </div>
  </header>

  <div class="placeholder-main">
    <section class="status-card" aria-labelledby="pakar-dasbor-title">
      <span class="verified-pill">STR Terverifikasi</span>
      <h1 id="pakar-dasbor-title">Dasbor Pakar — Berhasil Login</h1>
      <p class="lead">
        Halaman placeholder ini menandakan autentikasi Pakar dan verifikasi status STR telah berhasil pada Tahap 1 Portal
        Pakar Screna.
      </p>

      {#if session.user}
        <dl class="meta-grid">
          <div>
            <dt>Nama Pakar</dt>
            <dd>{session.user.nama}</dd>
          </div>
          <div>
            <dt>Nomor STR</dt>
            <dd class="mono">{session.user.nomorStr ?? '-'}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{session.user.email}</dd>
          </div>
          <div>
            <dt>Spesialisasi &amp; Instansi</dt>
            <dd>{session.user.spesialisasi ?? 'Dokter'} &bull; {session.user.instansi ?? '-'}</dd>
          </div>
        </dl>
      {/if}

      <div class="actions">
        <button type="button" class="logout-primary" disabled={loggingOut} onclick={handleLogout}>
          {loggingOut ? 'Keluar...' : 'Keluar dari Sesi Pakar'}
        </button>
      </div>
    </section>
  </div>

  <footer class="portal-footer">
    <span>Hasil skrining bukan diagnosis medis.</span>
    <strong>Screna Pakar Portal</strong>
  </footer>
</div>

<style>
  .pakar-dashboard-shell {
    --screna-primary: #0e7c7b;
    --screna-primary-hover: #0b6362;
    --screna-accent-bg: #e6f4f3;
    --screna-page-bg: #f5f7fa;
    --screna-surface: #ffffff;
    --screna-text: #1f2933;
    --screna-text-secondary: #616e7c;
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
    border: 1.5px solid #dce3ea;
    background: #ffffff;
    color: #c62828;
    border-radius: 9px;
    padding: 0.5rem 1rem;
    font: 600 0.86rem/1 var(--screna-font);
    cursor: pointer;
  }

  .logout-btn:hover:not(:disabled) {
    background: #fdecea;
    border-color: #f5c6cb;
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

  .verified-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.26rem 0.7rem;
    border-radius: 999px;
    background: #e8f5e9;
    color: #2e7d32;
    border: 1px solid #c8e6c9;
    font-size: 0.78rem;
    font-weight: 700;
    margin-bottom: 0.85rem;
  }

  .status-card h1 {
    margin: 0 0 0.5rem;
    font-size: 1.5rem;
    font-weight: 700;
    color: var(--screna-text);
    font-family: var(--screna-font);
  }

  .lead {
    margin: 0 0 1.35rem;
    font-size: 0.92rem;
    line-height: 1.55;
    color: var(--screna-text-secondary);
  }

  .meta-grid {
    margin: 0 0 1.45rem;
    padding: 1rem 1.15rem;
    background: #f9fbfc;
    border: 1px solid #e7edf2;
    border-radius: 12px;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 0.85rem 1.25rem;
  }

  .meta-grid dt {
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
    margin-bottom: 0.15rem;
  }

  .meta-grid dd {
    margin: 0;
    font-size: 0.92rem;
    font-weight: 600;
    color: var(--screna-text);
  }

  .meta-grid dd.mono {
    font-family: var(--font-mono);
    font-size: 0.84rem;
  }

  .logout-primary {
    border: none;
    border-radius: 10px;
    background: var(--screna-primary);
    color: #ffffff;
    padding: 0.75rem 1.25rem;
    font: 600 0.9rem/1 var(--screna-font);
    cursor: pointer;
  }

  .logout-primary:hover:not(:disabled) {
    background: var(--screna-primary-hover);
  }

  .portal-footer {
    padding: 0.95rem 1.5rem;
    border-top: 1px solid #e4e9ef;
    background: #ffffff;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1.5rem;
    flex-wrap: wrap;
    font-size: 0.82rem;
    color: var(--screna-text-secondary);
  }

  .portal-footer strong {
    color: #52606d;
  }
</style>
