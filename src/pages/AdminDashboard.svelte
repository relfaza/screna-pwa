<script lang="ts">
  import { onMount } from 'svelte';
  import AdminSidebar, { type AdminSection } from '../components/admin/AdminSidebar.svelte';
  import AdminTopbar from '../components/admin/AdminTopbar.svelte';
  import OperationalSummary from '../components/admin/OperationalSummary.svelte';
  import UserManagement from '../components/admin/UserManagement.svelte';
  import KnowledgeBase from '../components/admin/KnowledgeBase.svelte';
  import AuditLog from '../components/admin/AuditLog.svelte';
  import AdminProfile from '../components/admin/AdminProfile.svelte';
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
  let refreshing = $state(false);
  let error = $state<string | null>(null);
  let auditRefreshKey = $state(0);

  const pageTitle = $derived(
    activeSection === 'kb'
      ? 'Persetujuan Konten'
      : activeSection === 'pengguna'
        ? 'Dokter & Pengguna'
        : activeSection === 'audit'
          ? 'Log Audit & Keamanan'
          : activeSection === 'profil'
            ? 'Profil Admin'
            : 'Ringkasan & Analitik'
  );

  const showSearch = $derived(
    activeSection === 'kb' || activeSection === 'pengguna' || activeSection === 'audit'
  );

  const searchPlaceholder = $derived(
    activeSection === 'kb'
      ? 'Cari versi, pertanyaan, atau edukasi'
      : activeSection === 'pengguna'
        ? 'Cari nama, email, STR, atau instansi'
        : 'Cari pelaku, aktivitas, atau entitas'
  );

  const pendingKbCount = $derived(overview?.tataKelola?.siapPublikasi ?? 0);
  const pendingPakarCount = $derived(overview?.users.pendingPakar ?? 0);
  const lockedAccountsCount = $derived(overview?.kesehatanPlatform?.akunTerkunciSaatIni ?? 0);

  function notifyAuditUpdated(reloadSummary = false) {
    auditRefreshKey += 1;
    if (reloadSummary) void loadOverview(true);
  }

  function navigateTo(section: AdminSection) {
    if (activeSection !== section) {
      activeSection = section;
      searchQuery = '';
    }
  }

  $effect(() => {
    if (session.ready && (!session.user || session.user.peran !== 'admin')) {
      go('/');
    }
  });

  async function loadOverview(silent = false) {
    if (silent) refreshing = true;
    else loading = true;
    error = null;
    try {
      overview = await fetchAdminOverview();
    } catch (err) {
      if (!silent) error = errorMessage(err);
    } finally {
      loading = false;
      refreshing = false;
    }
  }

  onMount(() => {
    void loadOverview(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadOverview(true);
      }
    }, 30000);
    return () => window.clearInterval(timer);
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
  <title>{pageTitle} - Screna Portal Admin</title>
</svelte:head>

<div class="dashboard-shell">
  <AdminSidebar
    active={activeSection}
    pendingPakar={pendingPakarCount}
    {pendingKbCount}
    {loggingOut}
    {mobileOpen}
    onSelect={navigateTo}
    onLogout={handleLogout}
    onCloseMobile={() => (mobileOpen = false)}
  />

  <div class="dashboard-body">
    <AdminTopbar
      user={session.user}
      title={pageTitle}
      activeVersion={overview?.tataKelola?.versiAktif ?? overview?.kb?.publishedVersion ?? null}
      {showSearch}
      {searchQuery}
      {searchPlaceholder}
      pendingPakar={pendingPakarCount}
      {pendingKbCount}
      lockedAccounts={lockedAccountsCount}
      onSearchChange={(value) => (searchQuery = value)}
      onOpenMobileMenu={() => (mobileOpen = true)}
      onNavigate={navigateTo}
    />

    <div class="dashboard-content">
      {#if globalNotice}
        <div class="global-toast" role="status">
          <span>{globalNotice}</span>
          <button type="button" aria-label="Tutup" onclick={() => (globalNotice = null)}>&times;</button>
        </div>
      {/if}

      {#if activeSection === 'ringkasan'}
        <OperationalSummary
          user={session.user}
          {overview}
          {loading}
          {refreshing}
          {error}
          onRetry={() => loadOverview(false)}
          onRefresh={() => loadOverview(true)}
          onNavigate={navigateTo}
        />
      {:else if activeSection === 'kb'}
        <KnowledgeBase {searchQuery} onDataChanged={() => notifyAuditUpdated(true)} />
      {:else if activeSection === 'pengguna'}
        <UserManagement {searchQuery} onDataChanged={() => notifyAuditUpdated(true)} />
      {:else if activeSection === 'audit'}
        <AuditLog {searchQuery} refreshKey={auditRefreshKey} />
      {:else}
        <AdminProfile
          user={session.user}
          kontribusi={overview?.kontribusiAdmin ?? null}
          {loggingOut}
          onOpenChangePassword={() => (showPasswordModal = true)}
          onLogout={handleLogout}
          onProfileUpdated={(msg) => {
            globalNotice = msg;
            void loadOverview(true);
          }}
        />
      {/if}
    </div>

    <footer class="dashboard-footer">
      <span>Screna adalah alat skrining awal dan edukasi pencernaan. Data analitik bersifat agregat anonim sesuai prinsip perlindungan data pribadi.</span>
      <strong>Screna Portal Admin</strong>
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
    background: var(--screna-ambient-bg);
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
    max-width: 1240px;
    margin: 0 auto;
    padding: 1.75rem 2rem 2.5rem;
  }

  .global-toast {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.82rem 1.1rem;
    border-radius: 16px;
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
    background: var(--screna-glass);
    backdrop-filter: saturate(1.6) blur(14px);
    -webkit-backdrop-filter: saturate(1.6) blur(14px);
    border-top: 1px solid var(--screna-glass-border);
    padding: 0.9rem 2rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1.5rem;
    flex-wrap: wrap;
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
  }

  .dashboard-footer strong {
    font-weight: 700;
    color: var(--screna-text);
  }

  @media (max-width: 960px) {
    .dashboard-content {
      padding: 1.35rem 1.25rem 2rem;
    }

    .dashboard-footer {
      padding: 0.85rem 1.25rem;
    }
  }
</style>
