<script lang="ts">
  import PakarSidebar, { type PakarSection } from '../components/pakar/PakarSidebar.svelte';
  import PakarTopbar from '../components/pakar/PakarTopbar.svelte';
  import IncomingSummaries from '../components/pakar/IncomingSummaries.svelte';
  import { recordPakarLogoutAudit } from '../lib/pakarAuth';
  import { formatPakarDate, type PakarSummaryItem } from '../lib/pakarSummaries';
  import { go } from '../lib/router.svelte';
  import { clearAuth, session } from '../lib/session.svelte';

  let activeSection = $state<PakarSection>('ringkasan');
  let searchQuery = $state('');
  let mobileOpen = $state(false);
  let loggingOut = $state(false);
  let selectedSummary = $state<PakarSummaryItem | null>(null);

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
            onSelectSummary={handleSelectSummary}
          />

          <section class="detail-placeholder-section" aria-labelledby="detail-placeholder-heading">
            <div class="placeholder-head">
              <div>
                <h2 id="detail-placeholder-heading">Detail Skrining</h2>
                <p>Pratinjau ringkasan terpilih untuk tinjauan gejala dan aturan aktif (siap diisi penuh pada Tahap 3).</p>
              </div>
              <span class="stage-badge">Tahap 3</span>
            </div>

            {#if selectedSummary}
              <div class="selected-preview">
                <div class="preview-top">
                  <span class="code-chip">{selectedSummary.kode}</span>
                  <span class="preview-date">{formatPakarDate(selectedSummary.tanggal)}</span>
                  <span class={`mini-triage ${selectedSummary.kodeTriase.toLowerCase()}`}>
                    {selectedSummary.kodeTriase} &bull; {selectedSummary.labelTriase}
                  </span>
                </div>
                <dl class="preview-grid">
                  <div>
                    <dt>ID Ringkasan</dt>
                    <dd>#{selectedSummary.id} ({selectedSummary.kode})</dd>
                  </div>
                  <div>
                    <dt>Usia Pasien</dt>
                    <dd>{selectedSummary.usiaTahun} tahun</dd>
                  </div>
                  <div>
                    <dt>Dugaan Utama</dt>
                    <dd>{selectedSummary.dugaanUtama}</dd>
                  </div>
                  <div>
                    <dt>Aturan Aktif &amp; Akses</dt>
                    <dd>{selectedSummary.aturanAktif.join(', ') || '-'} &bull; {selectedSummary.sisaHariAkses} hari tersisa</dd>
                  </div>
                  <div class="span-full">
                    <dt>Keluhan Utama</dt>
                    <dd>{selectedSummary.keluhanUtama}</dd>
                  </div>
                </dl>
              </div>
            {:else}
              <div class="empty-placeholder">
                <p>Pilih salah satu baris aktif pada tabel <strong>Ringkasan Masuk</strong> di atas untuk melihat ringkasan terpilih di bagian ini.</p>
              </div>
            {/if}
          </section>
        </div>
      {:else if activeSection === 'detail'}
        <section class="detail-placeholder-section" aria-labelledby="detail-tab-heading">
          <div class="placeholder-head">
            <div>
              <h2 id="detail-tab-heading">Detail Skrining</h2>
              <p>Tampilan lengkap gejala pasien, jejak inferensi aturan, dan catatan klinis akan diisi pada Tahap 3 Portal Pakar.</p>
            </div>
            <span class="stage-badge">Tahap 3</span>
          </div>

          {#if selectedSummary}
            <div class="selected-preview">
              <div class="preview-top">
                <span class="code-chip">{selectedSummary.kode}</span>
                <span class="preview-date">{formatPakarDate(selectedSummary.tanggal)}</span>
                <span class={`mini-triage ${selectedSummary.kodeTriase.toLowerCase()}`}>
                  {selectedSummary.kodeTriase} &bull; {selectedSummary.labelTriase}
                </span>
              </div>
              <dl class="preview-grid">
                <div>
                  <dt>ID Ringkasan</dt>
                  <dd>#{selectedSummary.id} ({selectedSummary.kode})</dd>
                </div>
                <div>
                  <dt>Usia Pasien</dt>
                  <dd>{selectedSummary.usiaTahun} tahun</dd>
                </div>
                <div>
                  <dt>Dugaan Utama</dt>
                  <dd>{selectedSummary.dugaanUtama}</dd>
                </div>
                <div>
                  <dt>Aturan Aktif &amp; Akses</dt>
                  <dd>{selectedSummary.aturanAktif.join(', ') || '-'} &bull; {selectedSummary.sisaHariAkses} hari tersisa</dd>
                </div>
                <div class="span-full">
                  <dt>Keluhan Utama</dt>
                  <dd>{selectedSummary.keluhanUtama}</dd>
                </div>
              </dl>
            </div>
          {:else}
            <div class="empty-placeholder">
              <p>Belum ada ringkasan skrining yang dipilih. Kembali ke <strong>Ringkasan Masuk</strong> dan pilih salah satu baris aktif.</p>
            </div>
          {/if}

          <div class="placeholder-actions">
            <button type="button" class="back-btn" onclick={() => (activeSection = 'ringkasan')}>
              Kembali ke Ringkasan Masuk
            </button>
          </div>
        </section>
      {:else}
        <section class="placeholder-card" aria-labelledby="konten-placeholder-heading">
          <span class="stage-badge">Tahap 4</span>
          <h2 id="konten-placeholder-heading">Edit Konten Klinis</h2>
          <p>
            Editor draf aturan klinis, gejala, edukasi penyakit, dan pengiriman draf untuk validasi empat mata akan diisi
            pada Tahap 4 Portal Pakar Screna.
          </p>
          <button type="button" class="back-btn" onclick={() => (activeSection = 'ringkasan')}>
            Kembali ke Ringkasan Masuk
          </button>
        </section>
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

  .detail-placeholder-section {
    background: #ffffff;
    border: 1px solid #e4e9ef;
    border-radius: 14px;
    padding: 1.45rem 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 1.05rem;
    box-shadow: 0 1px 3px rgba(31, 41, 51, 0.03);
  }

  .placeholder-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .placeholder-head h2 {
    margin: 0 0 0.25rem;
    font-size: 1.08rem;
    font-weight: 700;
    color: #1f2933;
    font-family: var(--screna-font);
  }

  .placeholder-head p {
    margin: 0;
    font-size: 0.86rem;
    color: #616e7c;
  }

  .stage-badge {
    display: inline-flex;
    align-items: center;
    padding: 0.24rem 0.68rem;
    border-radius: 999px;
    background: #e6f4f3;
    color: #0e7c7b;
    font-size: 0.75rem;
    font-weight: 700;
    flex-shrink: 0;
  }

  .selected-preview {
    background: #f8fbfb;
    border: 1px solid #cde4e2;
    border-radius: 12px;
    padding: 1.1rem 1.2rem;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .preview-top {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
  }

  .code-chip {
    font-family: var(--font-mono);
    font-size: 0.8rem;
    font-weight: 700;
    color: #0e7c7b;
    background: #e6f4f3;
    padding: 0.2rem 0.55rem;
    border-radius: 7px;
  }

  .preview-date {
    font-size: 0.82rem;
    color: #616e7c;
  }

  .mini-triage {
    margin-left: auto;
    font-size: 0.76rem;
    font-weight: 700;
    padding: 0.22rem 0.62rem;
    border-radius: 999px;
  }

  .mini-triage.t1 {
    background: #fdecea;
    color: #c62828;
  }

  .mini-triage.t2 {
    background: #fff4e0;
    color: #9a5b00;
  }

  .mini-triage.t3 {
    background: #e8f5e9;
    color: #2e7d32;
  }

  .preview-grid {
    margin: 0;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.8rem 1.25rem;
  }

  .preview-grid .span-full {
    grid-column: span 2;
  }

  .preview-grid dt {
    font-size: 0.76rem;
    font-weight: 600;
    color: #616e7c;
    margin-bottom: 0.14rem;
  }

  .preview-grid dd {
    margin: 0;
    font-size: 0.89rem;
    font-weight: 600;
    color: #1f2933;
  }

  .empty-placeholder {
    border: 1px dashed #cbd5e1;
    border-radius: 12px;
    padding: 1.5rem 1.25rem;
    text-align: center;
    background: #fafcfd;
  }

  .empty-placeholder p {
    margin: 0 auto;
    font-size: 0.87rem;
    color: #616e7c;
  }

  .placeholder-actions {
    display: flex;
    justify-content: flex-start;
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
    gap: 0.75rem;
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
    max-width: 52ch;
    font-size: 0.9rem;
    line-height: 1.55;
    color: #616e7c;
  }

  .back-btn {
    border: 1.5px solid #c9e2e1;
    background: #ffffff;
    color: #0e7c7b;
    border-radius: 9px;
    padding: 0.55rem 1.05rem;
    font: 600 0.86rem/1 var(--screna-font);
    cursor: pointer;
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

  @media (max-width: 640px) {
    .preview-grid {
      grid-template-columns: 1fr;
    }

    .preview-grid .span-full {
      grid-column: span 1;
    }
  }
</style>
