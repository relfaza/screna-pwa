<script lang="ts">
  import { onMount } from 'svelte';
  import AdminSidebar, { type AdminSection } from '../components/admin/AdminSidebar.svelte';
  import AdminTopbar from '../components/admin/AdminTopbar.svelte';
  import OperationalSummary from '../components/admin/OperationalSummary.svelte';
  import UserManagement from '../components/admin/UserManagement.svelte';
  import KnowledgeBase from '../components/admin/KnowledgeBase.svelte';
  import AuditLog from '../components/admin/AuditLog.svelte';
  import ChangePasswordModal from '../components/ChangePasswordModal.svelte';
  import { errorMessage } from '../lib/api';
  import { clearLastAdminAudit, recordAdminLogoutAudit } from '../lib/adminAuth';
  import { fetchAdminOverview, type AdminOperationalOverview } from '../lib/adminOverview';
  import { go } from '../lib/router.svelte';
  import { clearAuth, session } from '../lib/session.svelte';

  let activeSection = $state<AdminSection>('ringkasan');
  let searchQuery = $state('');
  let mobileOpen = $state(false);
  let loggingOut = $state(false);
  let showPasswordModal = $state(false);
  let globalNotice = $state<string | null>(null);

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
      go('/');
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
      go('/');
    }
  }
</script>

<svelte:head>
  <title>Dashboard Admin - Screna Admin Portal</title>
</svelte:head>

<div class="dashboard-shell">
  <AdminSidebar
    active={activeSection}
    pendingPakar={overview?.users.pendingPakar ?? 0}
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
      pendingPakar={overview?.users.pendingPakar ?? 0}
      onSearchChange={(value) => (searchQuery = value)}
      onOpenMobileMenu={() => (mobileOpen = true)}
      onOpenChangePassword={() => (showPasswordModal = true)}
    />

    <div class="dashboard-content">
      {#if globalNotice}
        <div class="global-toast" role="status">
          <span>{globalNotice}</span>
          <button type="button" aria-label="Tutup" onclick={() => (globalNotice = null)}>&times;</button>
        </div>
      {/if}

      {#if activeSection === 'ringkasan'}
        <OperationalSummary {overview} {loading} {error} onRetry={loadOverview} />
      {:else if activeSection === 'pengguna'}
        <UserManagement {searchQuery} onDataChanged={() => notifyAuditUpdated(true)} />
      {:else if activeSection === 'kb'}
        <KnowledgeBase {searchQuery} onDataChanged={() => notifyAuditUpdated(true)} />
      {:else}
        <AuditLog {searchQuery} refreshKey={auditRefreshKey} />
      {/if}
    </div>

    <footer class="dashboard-footer">
      <span>Screna adalah alat skrining awal dan edukasi pencernaan. Hasilnya bukan diagnosis medis.</span>
      <strong>Screna Admin Portal</strong>
    </footer>
  </div>
</div>

<ChangePasswordModal
  open={showPasswordModal}
  onClose={() => (showPasswordModal = false)}
  onSuccess={(msg) => (globalNotice = msg)}
/>

<style>
  .dashboard-shell {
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

  .global-toast {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.8rem 1.05rem;
    border-radius: 14px;
    background: var(--t3-latar);
    border: 1px solid var(--t3-garis);
    color: var(--t3-teks);
    font-size: 0.88rem;
    font-weight: 600;
    margin-bottom: 1.15rem;
  }

  .global-toast button {
    border: none;
    background: none;
    color: inherit;
    font-size: 1.25rem;
    cursor: pointer;
    line-height: 1;
  }

  .dashboard-footer {
    background: var(--screna-surface);
    border-top: 1px solid var(--screna-border);
    padding: 0.95rem 2rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1.5rem;
    flex-wrap: wrap;
    font-size: 0.82rem;
    color: var(--screna-text-secondary);
  }

  .dashboard-footer strong {
    font-weight: 700;
    color: var(--screna-text);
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
