<script lang="ts">
  import { onMount } from 'svelte';
  import PakarSidebar, { type PakarSection } from '../components/pakar/PakarSidebar.svelte';
  import PakarTopbar from '../components/pakar/PakarTopbar.svelte';
  import PakarOverviewDashboard from '../components/pakar/PakarOverviewDashboard.svelte';
  import PakarPlayground from '../components/pakar/PakarPlayground.svelte';
  import PakarGovernance from '../components/pakar/PakarGovernance.svelte';
  import PakarProfile from '../components/pakar/PakarProfile.svelte';
  import ChangePasswordModal from '../components/ChangePasswordModal.svelte';
  import { recordPakarLogoutAudit } from '../lib/pakarAuth';
  import { fetchPakarOverview, type PakarClinicalOverview } from '../lib/pakarSummaries';
  import { go } from '../lib/router.svelte';
  import { clearAuth, session } from '../lib/session.svelte';

  let activeSection = $state<PakarSection>('dashboard');
  let mobileOpen = $state(false);
  let loggingOut = $state(false);
  let hasOpenDraft = $state(false);
  let overviewMeta = $state<PakarClinicalOverview | null>(null);
  let refreshKey = $state(0);
  let showPasswordModal = $state(false);
  let globalNotice = $state<string | null>(null);

  const pageTitle = $derived(
    activeSection === 'studio'
      ? 'Manajemen Skrining'
      : activeSection === 'validasi'
        ? 'Versi & Validasi'
        : activeSection === 'profil'
          ? 'Profil Dokter'
          : 'Dashboard Klinis'
  );

  const needsActionCount = $derived(
    overviewMeta?.tataKelola.drafTerbuka?.butuhValidasiSaya ||
      overviewMeta?.tataKelola.drafTerbuka?.catatanRevisiAdmin
      ? 1
      : 0
  );

  const openDraftFlag = $derived(hasOpenDraft || Boolean(overviewMeta?.tataKelola.drafTerbuka));

  $effect(() => {
    if (!session.ready) return;
    if (!session.user || session.user.peran !== 'dokter' || session.user.statusVerifikasi !== 'VERIFIED') {
      clearAuth();
      go('/');
    }
  });

  async function refreshOverviewMeta() {
    try {
      overviewMeta = await fetchPakarOverview();
    } catch {
      // Abaikan jika gagal menyegarkan metadata ringan; halaman aktif menangani error sendiri.
    }
  }

  onMount(() => {
    void refreshOverviewMeta();
  });

  function handleOverviewSync(data: PakarClinicalOverview) {
    overviewMeta = data;
  }

  function handleDataChanged() {
    refreshKey += 1;
    void refreshOverviewMeta();
  }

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
  <title>{pageTitle} - Screna Portal Ahli Pakar</title>
</svelte:head>

<div class="pakar-dashboard-shell">
  <PakarSidebar
    active={activeSection}
    user={session.user}
    hasOpenDraft={openDraftFlag}
    {needsActionCount}
    {loggingOut}
    {mobileOpen}
    onSelect={(section) => (activeSection = section)}
    onLogout={handleLogout}
    onCloseMobile={() => (mobileOpen = false)}
  />

  <div class="dashboard-body">
    <PakarTopbar
      user={session.user}
      title={pageTitle}
      activeVersion={overviewMeta?.tataKelola.versiAktif ?? null}
      openDraft={overviewMeta?.tataKelola.drafTerbuka ?? null}
      onOpenMobileMenu={() => (mobileOpen = true)}
      onNavigate={(section) => (activeSection = section)}
    />

    <div class="dashboard-content">
      {#if globalNotice}
        <div class="global-toast" role="status">
          <span>{globalNotice}</span>
          <button type="button" aria-label="Tutup" onclick={() => (globalNotice = null)}>&times;</button>
        </div>
      {/if}

      {#if activeSection === 'dashboard'}
        <PakarOverviewDashboard
          user={session.user}
          {refreshKey}
          onNavigate={(section) => (activeSection = section)}
          onOverviewSync={handleOverviewSync}
        />
      {:else if activeSection === 'studio'}
        <PakarPlayground
          onDraftChange={(v) => {
            hasOpenDraft = v;
            void refreshOverviewMeta();
          }}
        />
      {:else if activeSection === 'validasi'}
        <PakarGovernance
          onOpenStudio={() => (activeSection = 'studio')}
          onChanged={handleDataChanged}
        />
      {:else}
        <PakarProfile
          user={session.user}
          kontribusi={overviewMeta?.kontribusiSaya ?? null}
          {loggingOut}
          onOpenChangePassword={() => (showPasswordModal = true)}
          onLogout={handleLogout}
          onProfileUpdated={(msg) => (globalNotice = msg)}
        />
      {/if}
    </div>

    <footer class="dashboard-footer">
      <span>Screna adalah alat skrining awal dan edukasi pencernaan. Pasien diarahkan ke faskes terdekat, bukan diagnosis.</span>
      <strong>Screna Portal Ahli Pakar</strong>
    </footer>
  </div>
</div>

<ChangePasswordModal
  open={showPasswordModal}
  onClose={() => (showPasswordModal = false)}
  onSuccess={(msg) => (globalNotice = msg)}
/>

<style>
  .pakar-dashboard-shell {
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
