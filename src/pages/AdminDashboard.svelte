<script lang="ts">
  import { onMount } from 'svelte';
  import AdminSidebar, { type AdminSection } from '../components/admin/AdminSidebar.svelte';
  import AdminTopbar from '../components/admin/AdminTopbar.svelte';
  import OperationalSummary from '../components/admin/OperationalSummary.svelte';
  import UserManagement from '../components/admin/UserManagement.svelte';
  import { errorMessage } from '../lib/api';
  import { clearLastAdminAudit, recordAdminLogoutAudit } from '../lib/adminAuth';
  import { fetchAdminOverview, type AdminOperationalOverview } from '../lib/adminOverview';
  import { go } from '../lib/router.svelte';
  import { clearAuth, session } from '../lib/session.svelte';

  let activeSection = $state<AdminSection>('ringkasan');
  let searchQuery = $state('');
  let mobileOpen = $state(false);
  let loggingOut = $state(false);

  let overview = $state<AdminOperationalOverview | null>(null);
  let loading = $state(true);
  let error = $state<string | null>(null);

  const placeholderMeta: Record<Exclude<AdminSection, 'ringkasan' | 'pengguna'>, { title: string; desc: string }> = {
    kb: {
      title: 'Basis Pengetahuan',
      desc: 'Pemantauan versi basis pengetahuan dan status publikasi aturan klinis akan diisi pada tahap berikutnya.',
    },
    audit: {
      title: 'Log Audit',
      desc: 'Riwayat aktivitas keamanan sistem dan pencatatan audit UU PDP akan diisi pada tahap berikutnya.',
    },
  };

  $effect(() => {
    if (session.ready && (!session.user || session.user.peran !== 'admin')) {
      go('/admin/login');
    }
  });

  async function loadOverview() {
    loading = true;
    error = null;
    try {
      overview = await fetchAdminOverview();
    } catch (err) {
      error = errorMessage(err);
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void loadOverview();
  });

  async function handleLogout() {
    if (loggingOut) return;
    loggingOut = true;
    try {
      await recordAdminLogoutAudit();
    } finally {
      clearAuth();
      clearLastAdminAudit();
      loggingOut = false;
      go('/admin/login');
    }
  }
</script>

<svelte:head>
  <title>Dashboard Admin — Screna Admin Portal</title>
</svelte:head>

<div class="dashboard-shell">
  <AdminSidebar
    active={activeSection}
    {loggingOut}
    {mobileOpen}
    onSelect={(section) => (activeSection = section)}
    onLogout={handleLogout}
    onCloseMobile={() => (mobileOpen = false)}
  />

  <div class="dashboard-body">
    <AdminTopbar
      user={session.user}
      {searchQuery}
      onSearchChange={(value) => (searchQuery = value)}
      onOpenMobileMenu={() => (mobileOpen = true)}
    />

    <div class="dashboard-content">
      {#if activeSection === 'ringkasan'}
        <OperationalSummary {overview} {loading} {error} onRetry={loadOverview} />
      {:else if activeSection === 'pengguna'}
        <UserManagement {searchQuery} onDataChanged={() => void loadOverview()} />
      {:else}
        {@const meta = placeholderMeta[activeSection]}
        <section class="placeholder-section" aria-labelledby="section-placeholder-title">
          <div class="placeholder-card">
            <span class="placeholder-badge">Tahap Berikutnya</span>
            <h2 id="section-placeholder-title">{meta.title}</h2>
            <p>{meta.desc}</p>
            <button type="button" class="back-btn" onclick={() => (activeSection = 'ringkasan')}>
              Kembali ke Ringkasan
            </button>
          </div>
        </section>
      {/if}
    </div>

    <footer class="dashboard-footer">
      <span>Hasil skrining bukan diagnosis medis.</span>
      <strong>Screna Admin Portal</strong>
    </footer>
  </div>
</div>

<style>
  .dashboard-shell {
    --screna-primary: #0e7c7b;
    --screna-primary-hover: #0b6362;
    --screna-accent-bg: #e6f4f3;
    --screna-page-bg: #f5f7fa;
    --screna-surface: #ffffff;
    --screna-text: #1f2933;
    --screna-text-secondary: #616e7c;
    --screna-font: 'Inter', 'Poppins', var(--font);

    min-height: 100vh;
    width: 100%;
    display: flex;
    background: var(--screna-page-bg);
    color: var(--screna-text);
    font-family: var(--screna-font);
  }

  .dashboard-body {
    flex: 1;
    min-width: 0;
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }

  .dashboard-content {
    flex: 1;
    width: 100%;
    max-width: 1220px;
    margin: 0 auto;
    padding: 1.85rem 2rem 2.5rem;
  }

  .placeholder-section {
    display: flex;
    flex-direction: column;
  }

  .placeholder-card {
    background: #ffffff;
    border: 1px dashed #cbd5e1;
    border-radius: 16px;
    padding: 2.5rem 2rem;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.7rem;
  }

  .placeholder-badge {
    display: inline-flex;
    align-items: center;
    padding: 0.25rem 0.7rem;
    border-radius: 999px;
    background: #e6f4f3;
    color: #0e7c7b;
    font-size: 0.76rem;
    font-weight: 700;
  }

  .placeholder-card h2 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 700;
    color: #1f2933;
    font-family: var(--screna-font);
  }

  .placeholder-card p {
    margin: 0;
    max-width: 48ch;
    font-size: 0.9rem;
    line-height: 1.55;
    color: #616e7c;
  }

  .back-btn {
    margin-top: 0.5rem;
    border: 1.5px solid #c9e2e1;
    background: #ffffff;
    color: #0e7c7b;
    border-radius: 9px;
    padding: 0.55rem 1.05rem;
    font: 600 0.86rem/1 var(--screna-font);
    cursor: pointer;
    transition:
      background-color 0.15s ease,
      border-color 0.15s ease;
  }

  .back-btn:hover {
    background: #e6f4f3;
    border-color: #0e7c7b;
  }

  .dashboard-footer {
    background: #ffffff;
    border-top: 1px solid #e4e9ef;
    padding: 0.95rem 2rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1.5rem;
    flex-wrap: wrap;
    font-size: 0.82rem;
    color: #616e7c;
  }

  .dashboard-footer strong {
    font-weight: 600;
    color: #52606d;
  }

  @media (max-width: 960px) {
    .dashboard-content {
      padding: 1.4rem 1.25rem 2rem;
    }

    .dashboard-footer {
      padding: 0.9rem 1.25rem;
    }
  }
</style>
