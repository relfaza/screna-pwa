<script lang="ts">
  import PakarSidebar, { type PakarSection } from '../components/pakar/PakarSidebar.svelte';
  import PakarTopbar from '../components/pakar/PakarTopbar.svelte';
  import IncomingSummaries from '../components/pakar/IncomingSummaries.svelte';
  import ScreeningDetail from '../components/pakar/ScreeningDetail.svelte';
  import PakarPlayground from '../components/pakar/PakarPlayground.svelte';
  import ChangePasswordModal from '../components/ChangePasswordModal.svelte';
  import { recordPakarLogoutAudit } from '../lib/pakarAuth';
  import type { PakarSummaryDetail, PakarSummaryItem, PakarSummaryStats } from '../lib/pakarSummaries';
  import { go } from '../lib/router.svelte';
  import { clearAuth, session } from '../lib/session.svelte';

  let activeSection = $state<PakarSection>('ringkasan');
  let searchQuery = $state('');
  let mobileOpen = $state(false);
  let loggingOut = $state(false);
  let selectedSummary = $state<PakarSummaryItem | null>(null);
  let hasOpenDraft = $state(false);
  let summariesRefreshKey = $state(0);
  let summaryStats = $state<PakarSummaryStats>({ totalAktif: 0, baruCount: 0, t1BaruCount: 0, ditinjauCount: 0 });
  let showPasswordModal = $state(false);
  let globalNotice = $state<string | null>(null);

  const pageTitle = $derived(
    activeSection === 'playground'
      ? 'Playground Skrining'
      : activeSection === 'detail'
        ? 'Detail Skrining'
        : 'Ringkasan Pasien'
  );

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
  <title>Dashboard Pakar - Screna Pakar Portal</title>
</svelte:head>

<div class="pakar-dashboard-shell">
  <PakarSidebar
    active={activeSection}
    user={session.user}
    hasSelectedSummary={Boolean(selectedSummary)}
    {hasOpenDraft}
    baruCount={summaryStats.baruCount}
    t1BaruCount={summaryStats.t1BaruCount}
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
      {searchQuery}
      baruCount={summaryStats.baruCount}
      t1BaruCount={summaryStats.t1BaruCount}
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
        <div class="content-stack">
          <IncomingSummaries
            {searchQuery}
            selectedId={selectedSummary?.id ?? null}
            refreshKey={summariesRefreshKey}
            onSelectSummary={handleSelectSummary}
            onStatsChange={(s) => (summaryStats = s)}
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
        <PakarPlayground onDraftChange={(v) => (hasOpenDraft = v)} />
      {/if}
    </div>

    <footer class="dashboard-footer">
      <span>Screna adalah alat skrining awal dan edukasi pencernaan. Hasilnya bukan diagnosis medis.</span>
      <strong>Screna Pakar Portal</strong>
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

  .content-stack {
    display: flex;
    flex-direction: column;
    gap: 1.65rem;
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
