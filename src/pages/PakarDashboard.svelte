<script lang="ts">
  import PakarSidebar, { type PakarSection } from '../components/pakar/PakarSidebar.svelte';
  import PakarTopbar from '../components/pakar/PakarTopbar.svelte';
  import IncomingSummaries from '../components/pakar/IncomingSummaries.svelte';
  import ScreeningDetail from '../components/pakar/ScreeningDetail.svelte';
  import ClinicalContentEditor from '../components/pakar/ClinicalContentEditor.svelte';
  import { recordPakarLogoutAudit } from '../lib/pakarAuth';
  import type { PakarSummaryDetail, PakarSummaryItem } from '../lib/pakarSummaries';
  import { go } from '../lib/router.svelte';
  import { clearAuth, session } from '../lib/session.svelte';

  let activeSection = $state<PakarSection>('ringkasan');
  let searchQuery = $state('');
  let mobileOpen = $state(false);
  let loggingOut = $state(false);
  let selectedSummary = $state<PakarSummaryItem | null>(null);
  let summariesRefreshKey = $state(0);

  $effect(() => {
    if (!session.ready) return;
    if (!session.user || session.user.peran !== 'dokter' || session.user.statusVerifikasi !== 'VERIFIED') {
      clearAuth();
      go('/');
    }
  });

  function handleSelectSummary(item: PakarSummaryItem) {
    selectedSummary = item;
  }

  function handleNoteSaved(updated: PakarSummaryDetail) {
    selectedSummary = updated;
    summariesRefreshKey += 1;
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
  <title>Dashboard Pakar — Screna Pakar Portal</title>
</svelte:head>

<div class="pakar-dashboard-shell">
  <PakarSidebar
    active={activeSection}
    user={session.user}
    hasSelectedSummary={Boolean(selectedSummary)}
    {loggingOut}
    {mobileOpen}
    onSelect={(section) => (activeSection = section)}
    onLogout={handleLogout}
    onCloseMobile={() => (mobileOpen = false)}
  />

  <div class="dashboard-body">
    <PakarTopbar
      user={session.user}
      {searchQuery}
      onSearchChange={(value) => (searchQuery = value)}
      onOpenMobileMenu={() => (mobileOpen = true)}
    />

    <div class="dashboard-content">
      {#if activeSection === 'ringkasan'}
        <div class="content-stack">
          <IncomingSummaries
            {searchQuery}
            selectedId={selectedSummary?.id ?? null}
            refreshKey={summariesRefreshKey}
            onSelectSummary={handleSelectSummary}
          />

          <ScreeningDetail
            selectedId={selectedSummary?.id ?? null}
            onNoteSaved={handleNoteSaved}
          />
        </div>
      {:else if activeSection === 'detail'}
        <ScreeningDetail
          selectedId={selectedSummary?.id ?? null}
          showBackButton={true}
          onBackToList={() => (activeSection = 'ringkasan')}
          onNoteSaved={handleNoteSaved}
        />
      {:else}
        <ClinicalContentEditor />
      {/if}
    </div>

    <footer class="dashboard-footer">
      <span>Hasil skrining bukan diagnosis medis.</span>
      <strong>Screna Pakar Portal</strong>
    </footer>
  </div>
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

  .content-stack {
    display: flex;
    flex-direction: column;
    gap: 1.65rem;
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
