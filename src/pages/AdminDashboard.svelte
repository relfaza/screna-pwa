<script lang="ts">
  import { onMount } from 'svelte';
  import AdminSidebar, { type AdminSection } from '../components/admin/AdminSidebar.svelte';
  import AdminTopbar from '../components/admin/AdminTopbar.svelte';
  import OperationalSummary from '../components/admin/OperationalSummary.svelte';
  import UserManagement from '../components/admin/UserManagement.svelte';
  import KnowledgeBase from '../components/admin/KnowledgeBase.svelte';
  import AuditLog from '../components/admin/AuditLog.svelte';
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
  let auditRefreshKey = $state(0);

  function notifyAuditUpdated(reloadSummary = false) {
    auditRefreshKey += 1;
    if (reloadSummary) void loadOverview();
  }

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
        <UserManagement {searchQuery} onDataChanged={() => notifyAuditUpdated(true)} />
      {:else if activeSection === 'kb'}
        <KnowledgeBase {searchQuery} onDataChanged={() => notifyAuditUpdated(false)} />
      {:else}
        <AuditLog {searchQuery} refreshKey={auditRefreshKey} />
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
