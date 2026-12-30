<script lang="ts">
  import { onMount } from 'svelte';
  import type { RegressionReport } from '../../../shared/types';
  import { cleanTechnicalCodes, triageHumanLabel } from '../../../shared/clinicalLabels';
  import { api, errorMessage } from '../../lib/api';
  import { formatWibTimestamp } from '../../lib/adminOverview';
  import { fetchPakarOverview, type PakarClinicalOverview } from '../../lib/pakarSummaries';

  interface Props {
    onOpenStudio: () => void;
    onChanged?: () => void;
  }

  let { onOpenStudio, onChanged }: Props = $props();

  let overview = $state<PakarClinicalOverview | null>(null);
  let loading = $state(true);
  let busy = $state<string | null>(null);
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);
  let lastRegression = $state<RegressionReport | null>(null);

  async function loadData(silent = false) {
    if (!silent) loading = true;
    error = null;
    try {
      overview = await fetchPakarOverview();
    } catch (err) {
      error = errorMessage(err);
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void loadData(false);
  });

  const openDraft = $derived(overview?.tataKelola.drafTerbuka ?? null);
  const versions = $derived(overview?.tataKelola.riwayatVersi ?? []);

  function statusLabel(status: string): string {
    if (status === 'PUBLISHED') return 'Aktif di Aplikasi';
    if (status === 'VALIDATED') return 'Menunggu Publikasi Admin';
    if (status === 'DRAFT') return 'Draf Sunting';
    return 'Arsip';
  }

  async function runSafetyCheck(versi: number) {
    busy = 'regression';
    error = null;
    notice = null;
    try {
      const report = await api.post<RegressionReport>(`/api/kb-admin/versions/${versi}/regression`, {});
      lastRegression = report;
      notice = report.passed
        ? `Uji keamanan klinis versi ${versi} lulus (deteksi bahaya ${report.redFlagSensitivity}%, ketepatan ${report.triageAccuracy}%).`
        : `Uji keamanan klinis versi ${versi} belum lulus. Periksa kembali skenario yang perlu diperbaiki.`;
      await loadData(true);
      onChanged?.();
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = null;
    }
  }

  async function validateDraft(versi: number) {
    busy = 'validate';
    error = null;
    notice = null;
    try {
      await api.post(`/api/kb-admin/versions/${versi}/validate`, {});
      notice = `Versi ${versi} berhasil divalidasi dan diserahkan ke Admin untuk diterbitkan ke aplikasi Android.`;
      await loadData(true);
      onChanged?.();
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = null;
    }
  }
</script>

<section class="gov-shell" aria-labelledby="gov-title">
  <header class="glass-card gov-head">
    <div>
      <h2 id="gov-title">Versi &amp; Validasi Empat Mata</h2>
      <p>
        Pantau riwayat perubahan pertanyaan, jalankan uji keamanan klinis otomatis, dan lakukan validasi silang antar
        dokter sebelum pembaruan diterbitkan Admin ke aplikasi pasien.
      </p>
    </div>
    <button type="button" class="btn-primary" onclick={onOpenStudio}>
      Buka Manajemen Skrining
    </button>
  </header>

  {#if notice}
    <div class="glass-alert ok" role="status" aria-live="polite">
      <span>{notice}</span>
      <button type="button" aria-label="Tutup" onclick={() => (notice = null)}>&times;</button>
    </div>
  {/if}

  {#if error}
    <div class="glass-alert bad" role="alert">
      <span>{error}</span>
      <button type="button" aria-label="Tutup" onclick={() => (error = null)}>&times;</button>
    </div>
  {/if}

  {#if loading && !overview}
    <div class="glass-card loading-box" role="status" aria-label="Memuat riwayat versi">
      Memuat riwayat versi dan status validasi...
    </div>
  {:else if overview}
    <!-- Kartu Fokus Draf Terbuka -->
    {#if openDraft}
      <article class="glass-card draft-card">
        <div class="draft-top">
          <div>
            <span class="soft-pill" class:accent={openDraft.status === 'DRAFT'} class:ok={openDraft.status === 'VALIDATED'}>
              {statusLabel(openDraft.status)}
            </span>
            <h3>Pembaruan Skrining Versi {openDraft.versi}</h3>
            <p class="draft-sub">
              Penyusun: {openDraft.penyusun.length > 0 ? openDraft.penyusun.join(', ') : 'Belum ada perubahan tercatat'}
            </p>
          </div>

          <div class="draft-actions">
            <button
              type="button"
              class="btn-glass"
              disabled={busy !== null}
              onclick={() => runSafetyCheck(openDraft.versi)}
            >
              {busy === 'regression' ? 'Menguji...' : 'Uji Keamanan Klinis'}
            </button>

            {#if openDraft.status === 'DRAFT'}
              <button
                type="button"
                class="btn-primary"
                disabled={busy !== null || !openDraft.ujiKeamananLulus || openDraft.sayaPenyusun}
                title={openDraft.sayaPenyusun
                  ? 'Validasi wajib dilakukan oleh rekan dokter yang berbeda dari penyusun draf.'
                  : !openDraft.ujiKeamananLulus
                    ? 'Jalankan uji keamanan klinis hingga lulus terlebih dahulu.'
                    : 'Validasi dan serahkan ke Admin'}
                onclick={() => validateDraft(openDraft.versi)}
              >
                {busy === 'validate' ? 'Memvalidasi...' : 'Validasi & Serahkan ke Admin'}
              </button>
            {/if}
          </div>
        </div>

        <div class="step-track">
          <div class="st-item done">
            <span class="st-num">1</span>
            <div>
              <strong>Penyusunan Pakar</strong>
              <span>Pertanyaan, logika, dan edukasi</span>
            </div>
          </div>
          <div class="st-item" class:done={openDraft.ujiKeamananLulus}>
            <span class="st-num">2</span>
            <div>
              <strong>Uji Keamanan</strong>
              <span>
                {#if openDraft.sensitivitasBahaya !== null}
                  Bahaya {openDraft.sensitivitasBahaya}% · Ketepatan {openDraft.ketepatanPenanganan}%
                {:else}
                  Wajib deteksi bahaya 100%
                {/if}
              </span>
            </div>
          </div>
          <div class="st-item" class:done={openDraft.status === 'VALIDATED'}>
            <span class="st-num">3</span>
            <div>
              <strong>Validasi Rekan Dokter</strong>
              <span>
                {#if openDraft.status === 'VALIDATED'}
                  Selesai diverifikasi
                {:else if openDraft.sayaPenyusun}
                  Menunggu dokter lain
                {:else}
                  Siap Anda tinjau
                {/if}
              </span>
            </div>
          </div>
          <div class="st-item">
            <span class="st-num">4</span>
            <div>
              <strong>Publikasi Admin</strong>
              <span>Sinkron ke Aplikasi Android</span>
            </div>
          </div>
        </div>

        {#if openDraft.catatanRevisiAdmin}
          <div class="rev-note">
            <strong>Catatan Revisi Admin:</strong> {openDraft.catatanRevisiAdmin}
          </div>
        {/if}

        {#if openDraft.sayaPenyusun && openDraft.status === 'DRAFT'}
          <p class="four-eyes-note">
            Prinsip pemeriksaan silang dua dokter aktif: karena Anda turut menyusun draf ini, tombol validasi hanya dapat
            ditekan oleh rekan dokter lain yang terverifikasi.
          </p>
        {/if}
      </article>
    {:else}
      <article class="glass-card draft-card calm">
        <div>
          <span class="soft-pill ok">Semua Sinkron</span>
          <h3>Versi {overview.tataKelola.versiAktif} Sedang Aktif di Aplikasi Pasien</h3>
          <p class="draft-sub">
            Tidak ada draf pembaruan yang menunggu validasi saat ini. Gunakan Manajemen Skrining bila Anda ingin
            menyiapkan pembaruan pertanyaan atau panduan edukasi baru.
          </p>
        </div>
        <button type="button" class="btn-glass" onclick={onOpenStudio}>Susun Versi Baru</button>
      </article>
    {/if}

    <!-- Laporan Uji Keamanan Klinis Terkini -->
    {#if lastRegression}
      <article class="glass-card report-card">
        <div class="report-head">
          <div>
            <h3>Laporan Uji Keamanan Klinis</h3>
            <p>
              Hasil pemeriksaan otomatis pada {lastRegression.totalVignettes} skenario pasien.
            </p>
          </div>
          <span class="soft-pill" class:ok={lastRegression.passed} class:bad={!lastRegression.passed}>
            {lastRegression.passed ? 'Lulus Standar' : 'Perlu Perbaikan'}
          </span>
        </div>

        <div class="report-metrics">
          <div class="rm-tile">
            <span>Deteksi Tanda Bahaya</span>
            <strong>{lastRegression.redFlagSensitivity}%</strong>
            <small>Target wajib: 100%</small>
          </div>
          <div class="rm-tile">
            <span>Ketepatan Penanganan</span>
            <strong>{lastRegression.triageAccuracy}%</strong>
            <small>Target minimal: 90%</small>
          </div>
          <div class="rm-tile">
            <span>Skenario Lulus</span>
            <strong>{lastRegression.vignetteDetails.filter((d) => d.passed).length} / {lastRegression.totalVignettes}</strong>
            <small>Pemeriksaan menyeluruh</small>
          </div>
        </div>

        {#if !lastRegression.passed}
          {@const failedCases = lastRegression.tcDetails.filter((d) => !d.passed)}
          {#if failedCases.length > 0}
            <ul class="fail-list">
              {#each failedCases.slice(0, 6) as fc (fc.id)}
                <li>
                  <strong>{cleanTechnicalCodes(fc.title)}</strong>
                  <span>
                    Harapan: {triageHumanLabel(fc.expectedTriage)} · Hasil sistem: {triageHumanLabel(fc.actualTriage)}
                  </span>
                </li>
              {/each}
            </ul>
          {/if}
        {/if}
      </article>
    {/if}

    <!-- Daftar Riwayat Seluruh Versi -->
    <article class="glass-card history-card">
      <div class="history-head">
        <h3>Riwayat Seluruh Versi</h3>
        <span class="meta-chip">{versions.length} versi tercatat</span>
      </div>

      <div class="version-list">
        {#each versions as ver (ver.versi)}
          <div class="version-row">
            <div class="vr-left">
              <div class="vr-title-line">
                <strong>Versi {ver.versi}</strong>
                <span
                  class="soft-pill"
                  class:ok={ver.status === 'PUBLISHED' || ver.status === 'VALIDATED'}
                  class:accent={ver.status === 'DRAFT'}
                >
                  {statusLabel(ver.status)}
                </span>
                {#if ver.butuhValidasiSaya}
                  <span class="soft-pill warn">Perlu Validasi Anda</span>
                {/if}
              </div>
              <p class="vr-note">{ver.catatan || 'Pembaruan isi klinis skrining dan edukasi.'}</p>
              <div class="vr-meta">
                <span>Penyusun: {ver.penyusun.length > 0 ? ver.penyusun.join(', ') : 'Sistem awal'}</span>
                {#if ver.validatorNama}
                  <span>· Validator: {ver.validatorNama}</span>
                {/if}
                {#if ver.penerbitNama}
                  <span>· Diterbitkan: {ver.penerbitNama}</span>
                {/if}
              </div>
            </div>

            <div class="vr-right">
              <div class="vr-stats">
                <span>{ver.jumlahAturan} aturan</span>
                {#if ver.sensitivitasBahaya !== null}
                  <span>· Bahaya {ver.sensitivitasBahaya}%</span>
                {/if}
                {#if ver.ketepatanPenanganan !== null}
                  <span>· Tepat {ver.ketepatanPenanganan}%</span>
                {/if}
              </div>
              <span class="vr-time">{formatWibTimestamp(ver.diperbaruiPada)}</span>
            </div>
          </div>
        {/each}
      </div>
    </article>
  {/if}
</section>

<style>
  .gov-shell {
    display: flex;
    flex-direction: column;
    gap: 1.2rem;
  }

  .glass-card {
    background: var(--screna-glass-card);
    backdrop-filter: saturate(1.8) blur(18px);
    -webkit-backdrop-filter: saturate(1.8) blur(18px);
    border: 1px solid var(--screna-glass-border);
    box-shadow: var(--screna-glass-specular), var(--screna-shadow-sm);
    border-radius: 22px;
    padding: 1.35rem 1.5rem;
  }

  .gov-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem 1.5rem;
    flex-wrap: wrap;
  }

  .gov-head h2 {
    margin: 0 0 0.25rem;
    font-size: 1.35rem;
    font-weight: 800;
    letter-spacing: -0.025em;
  }

  .gov-head p {
    margin: 0;
    font-size: 0.86rem;
    color: var(--screna-text-secondary);
    max-width: 66ch;
    line-height: 1.45;
  }

  .btn-primary,
  .btn-glass {
    min-height: 40px;
    padding: 0.5rem 1.15rem;
    border-radius: 999px;
    font: 700 0.84rem/1 var(--screna-font);
    cursor: pointer;
    white-space: nowrap;
  }

  .btn-primary {
    border: none;
    background: var(--screna-primary-gradient);
    color: #ffffff;
    box-shadow: 0 8px 20px rgba(14, 165, 233, 0.24);
  }

  .btn-glass {
    border: 1px solid var(--screna-glass-border);
    background: var(--screna-glass-strong);
    color: var(--screna-text);
  }

  .btn-primary:disabled,
  .btn-glass:disabled {
    opacity: 0.52;
    cursor: not-allowed;
  }

  .glass-alert {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.85rem 1.15rem;
    border-radius: 16px;
    font-size: 0.86rem;
    font-weight: 600;
    border: 1px solid;
  }

  .glass-alert.ok {
    background: var(--t3-latar);
    border-color: var(--t3-garis);
    color: var(--t3-teks);
  }

  .glass-alert.bad {
    background: var(--t1-latar);
    border-color: var(--t1-garis);
    color: var(--t1-teks);
  }

  .glass-alert button {
    border: none;
    background: none;
    color: inherit;
    font-size: 1.2rem;
    cursor: pointer;
  }

  .loading-box {
    text-align: center;
    font-size: 0.88rem;
    color: var(--screna-text-secondary);
    padding: 2.2rem;
  }

  .draft-card {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
  }

  .draft-card.calm {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .draft-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .draft-card h3 {
    margin: 0.45rem 0 0.2rem;
    font-size: 1.18rem;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  .draft-sub {
    margin: 0;
    font-size: 0.83rem;
    color: var(--screna-text-secondary);
    max-width: 64ch;
  }

  .draft-actions {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    flex-wrap: wrap;
  }

  .soft-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.2rem 0.65rem;
    border-radius: 999px;
    background: var(--screna-surface-2);
    color: var(--screna-text-secondary);
    font-size: 0.72rem;
    font-weight: 700;
  }

  .soft-pill.accent {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .soft-pill.ok {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .soft-pill.warn {
    background: var(--t2-latar);
    color: var(--t2-teks);
  }

  .soft-pill.bad {
    background: var(--t1-latar);
    color: var(--t1-teks);
  }

  .step-track {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.7rem;
  }

  .st-item {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.78rem 0.9rem;
    border-radius: 15px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
  }

  .st-item.done {
    background: var(--screna-accent-soft);
    border-color: var(--screna-accent-border);
  }

  .st-num {
    width: 26px;
    height: 26px;
    border-radius: 999px;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    color: var(--screna-text-secondary);
    display: grid;
    place-items: center;
    font-size: 0.78rem;
    font-weight: 800;
    flex-shrink: 0;
  }

  .st-item.done .st-num {
    background: var(--screna-primary);
    border-color: var(--screna-primary);
    color: #ffffff;
  }

  .st-item strong {
    display: block;
    font-size: 0.82rem;
    color: var(--screna-text);
  }

  .st-item span:last-child {
    font-size: 0.74rem;
    color: var(--screna-text-secondary);
  }

  .rev-note {
    padding: 0.8rem 1rem;
    border-radius: 14px;
    background: var(--t2-latar);
    border: 1px solid var(--t2-garis);
    color: var(--t2-teks);
    font-size: 0.84rem;
  }

  .four-eyes-note {
    margin: 0;
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
  }

  .report-card {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .report-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .report-head h3,
  .history-head h3 {
    margin: 0 0 0.16rem;
    font-size: 1.04rem;
    font-weight: 800;
  }

  .report-head p {
    margin: 0;
    font-size: 0.82rem;
    color: var(--screna-text-secondary);
  }

  .report-metrics {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.75rem;
  }

  .rm-tile {
    padding: 0.85rem 1rem;
    border-radius: 16px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    display: flex;
    flex-direction: column;
    gap: 0.16rem;
    font-variant-numeric: tabular-nums;
  }

  .rm-tile span {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
  }

  .rm-tile strong {
    font-size: 1.38rem;
    font-weight: 800;
    color: var(--screna-text);
  }

  .rm-tile small {
    font-size: 0.72rem;
    color: var(--screna-text-secondary);
  }

  .fail-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .fail-list li {
    padding: 0.65rem 0.9rem;
    border-radius: 12px;
    background: var(--t1-latar);
    color: var(--t1-teks);
    display: flex;
    flex-direction: column;
    gap: 0.12rem;
    font-size: 0.8rem;
  }

  .history-card {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .history-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .meta-chip {
    padding: 0.2rem 0.65rem;
    border-radius: 999px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    color: var(--screna-text-secondary);
    font-size: 0.74rem;
    font-weight: 700;
  }

  .version-list {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }

  .version-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
    padding: 0.95rem 1.1rem;
    border-radius: 16px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
  }

  .vr-left {
    display: flex;
    flex-direction: column;
    gap: 0.26rem;
    min-width: 0;
    flex: 1;
  }

  .vr-title-line {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
    font-size: 0.94rem;
  }

  .vr-note {
    margin: 0;
    font-size: 0.83rem;
    color: var(--screna-text);
  }

  .vr-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    font-size: 0.75rem;
    color: var(--screna-text-secondary);
  }

  .vr-right {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.2rem;
    font-variant-numeric: tabular-nums;
  }

  .vr-stats {
    display: flex;
    gap: 0.3rem;
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--screna-text);
  }

  .vr-time {
    font-size: 0.73rem;
    color: var(--screna-text-secondary);
  }

  @media (max-width: 960px) {
    .step-track {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .report-metrics {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    .step-track {
      grid-template-columns: 1fr;
    }
    .vr-right {
      align-items: flex-start;
    }
  }
</style>
