<script lang="ts">
  import { onMount } from 'svelte';
  import type { UserProfile } from '../../../shared/types';
  import { errorMessage } from '../../lib/api';
  import { formatNumberId, formatWibTimestamp } from '../../lib/adminOverview';
  import { formatAuditWibTime } from '../../lib/adminAuditLog';
  import { fetchPakarOverview, type PakarClinicalOverview } from '../../lib/pakarSummaries';
  import type { PakarSection } from './PakarSidebar.svelte';

  interface Props {
    user: UserProfile | null;
    refreshKey?: number;
    onNavigate: (section: PakarSection) => void;
    onOverviewSync?: (overview: PakarClinicalOverview) => void;
  }

  let { user, refreshKey = 0, onNavigate, onOverviewSync }: Props = $props();

  let overview = $state<PakarClinicalOverview | null>(null);
  let loading = $state(true);
  let refreshing = $state(false);
  let error = $state<string | null>(null);
  let lastSyncedLabel = $state('');
  let hoveredDayIdx = $state<number | null>(null);

  let lastRefreshKey = 0;
  let requestSeq = 0;

  async function loadOverview(silent = false) {
    const seq = ++requestSeq;
    if (silent) refreshing = true;
    else loading = true;
    error = null;
    try {
      const res = await fetchPakarOverview();
      if (seq !== requestSeq) return;
      overview = res;
      onOverviewSync?.(res);
      lastSyncedLabel = new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date());
    } catch (err) {
      if (seq !== requestSeq) return;
      if (!silent) error = errorMessage(err);
    } finally {
      if (seq === requestSeq) {
        loading = false;
        refreshing = false;
      }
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

  $effect(() => {
    if (refreshKey !== lastRefreshKey) {
      lastRefreshKey = refreshKey;
      void loadOverview(true);
    }
  });

  const doctorName = $derived(user?.nama ?? 'Ahli Pakar');
  const doctorSub = $derived(
    [user?.spesialisasi ?? 'Dokter Umum', user?.instansi ?? 'Layanan Kesehatan Screna'].join(' · ')
  );

  const maxDailyTotal = $derived.by(() => {
    if (!overview || overview.populasi.trenHarian.length === 0) return 1;
    return Math.max(...overview.populasi.trenHarian.map((d) => d.total), 4);
  });

  const activeDayDetail = $derived.by(() => {
    if (!overview) return null;
    const list = overview.populasi.trenHarian;
    if (list.length === 0) return null;
    if (hoveredDayIdx !== null && list[hoveredDayIdx]) return list[hoveredDayIdx];
    return list[list.length - 1];
  });

  const hasTriageDist = $derived.by(() => {
    if (!overview) return false;
    const d = overview.populasi.distribusiPenanganan;
    return d.darurat.jumlah + d.konsultasi.jumlah + d.mandiri.jumlah > 0;
  });

  const trendText = $derived.by(() => {
    if (!overview) return '';
    const v = overview.populasi.tren7HariPersen;
    if (v === 0) return 'Stabil dibanding 7 hari lalu';
    return `${v > 0 ? '+' : ''}${v}% dibanding 7 hari lalu`;
  });

  function formatDurationLabel(seconds: number): string {
    if (!seconds || seconds <= 0) return 'Belum tercatat';
    if (seconds < 60) return `${seconds} detik`;
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return s > 0 ? `${m} mnt ${s} dtk` : `${m} menit`;
  }
</script>

<section class="overview-shell" aria-labelledby="pakar-home-title">
  <!-- Hero Ringkas Apple Liquid Glass -->
  <header class="glass-card hero-card">
    <div class="hero-copy">
      <div class="hero-pills">
        <span class="soft-pill accent">STR Terverifikasi</span>
        {#if overview}
          <span class="soft-pill ok">Versi {overview.tataKelola.versiAktif} Aktif di Android</span>
        {/if}
        {#if lastSyncedLabel}
          <span class="sync-stamp">Sinkron {lastSyncedLabel}</span>
        {/if}
      </div>
      <h2 id="pakar-home-title">Selamat datang, {doctorName}</h2>
      <p class="hero-sub">
        {doctorSub} · Pusat pemantauan mutu skrining dan pengelolaan edukasi pencernaan (tanpa layanan konsultasi pasien).
      </p>
    </div>

    <div class="hero-actions">
      <button
        type="button"
        class="btn-glass"
        disabled={loading || refreshing}
        onclick={() => loadOverview(true)}
      >
        {refreshing ? 'Menyegarkan...' : 'Segarkan'}
      </button>
      <button type="button" class="btn-primary" onclick={() => onNavigate('studio')}>
        Kelola Skrining &amp; Edukasi
      </button>
    </div>
  </header>

  {#if error && !overview}
    <div class="glass-alert bad" role="alert">
      <span>{error}</span>
      <button type="button" class="retry-pill" onclick={() => loadOverview(false)}>Coba lagi</button>
    </div>
  {:else if loading && !overview}
    <div class="kpi-grid" aria-busy="true" aria-label="Memuat dashboard ahli pakar">
      {#each [1, 2, 3, 4] as item (item)}
        <div class="glass-card kpi-card skeleton">
          <div class="sk short"></div>
          <div class="sk big"></div>
          <div class="sk med"></div>
        </div>
      {/each}
    </div>
  {:else if overview}
    <!-- Banner Tata Kelola Kondisional (tanpa garis pinggir warna) -->
    {#if overview.tataKelola.drafTerbuka?.butuhValidasiSaya}
      <div class="glass-banner info" role="region" aria-label="Validasi rekan dokter">
        <div class="gb-copy">
          <strong>Pembaruan skrining versi {overview.tataKelola.drafTerbuka.versi} siap Anda validasi</strong>
          <span>
            Draf rekan dokter sudah lulus uji keamanan klinis dan menunggu pemeriksaan silang dua dokter sebelum
            diterbitkan Admin ke aplikasi pasien.
          </span>
        </div>
        <button type="button" class="gb-btn" onclick={() => onNavigate('validasi')}>
          Periksa &amp; Validasi
        </button>
      </div>
    {/if}

    {#if overview.tataKelola.drafTerbuka?.catatanRevisiAdmin}
      <div class="glass-banner warn" role="region" aria-label="Catatan revisi admin">
        <div class="gb-copy">
          <strong>Draf versi {overview.tataKelola.drafTerbuka.versi} memerlukan revisi dari Admin</strong>
          <span>{overview.tataKelola.drafTerbuka.catatanRevisiAdmin}</span>
        </div>
        <button type="button" class="gb-btn warn" onclick={() => onNavigate('studio')}>
          Perbaiki Draf
        </button>
      </div>
    {/if}

    {#if overview.tataKelola.drafTerbuka && overview.tataKelola.drafTerbuka.status === 'DRAFT' && !overview.tataKelola.drafTerbuka.ujiKeamananLulus && !overview.tataKelola.drafTerbuka.catatanRevisiAdmin}
      <div class="glass-banner neutral" role="status">
        <div class="gb-copy">
          <strong>Draf versi {overview.tataKelola.drafTerbuka.versi} belum lulus uji keamanan klinis</strong>
          <span>Jalankan uji keamanan otomatis di halaman Versi &amp; Validasi sebelum diserahkan ke rekan dokter.</span>
        </div>
        <button type="button" class="gb-btn neutral" onclick={() => onNavigate('validasi')}>
          Buka Uji Keamanan
        </button>
      </div>
    {/if}

    <!-- 4 Kartu KPI Kesehatan Sistem Skrining -->
    <div class="kpi-grid">
      <article class="glass-card kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Keselamatan Versi Aktif</span>
          <span class="kpi-icon ok" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="M12 3L18.5 5.6V10.8C18.5 15.1 15.7 18.8 12 20C8.3 18.8 5.5 15.1 5.5 10.8V5.6L12 3Z"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linejoin="round"
              />
              <path
                d="M9.1 11.9L11.1 13.9L15.1 9.9"
                stroke="currentColor"
                stroke-width="1.85"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </span>
        </div>
        <div class="kpi-value">Versi {overview.tataKelola.versiAktif}</div>
        <p class="kpi-sub">
          Deteksi bahaya <strong>{overview.tataKelola.sensitivitasAktif ?? 100}%</strong>
          {#if overview.tataKelola.ketepatanAktif !== null}
            · Ketepatan {overview.tataKelola.ketepatanAktif}%
          {/if}
        </p>
      </article>

      <article class="glass-card kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Volume Skrining 7 Hari</span>
          <span class="kpi-icon sky" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="M4 13H7.5L10 6.5L13.5 17.5L16 13H20"
                stroke="currentColor"
                stroke-width="1.85"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </span>
        </div>
        <div class="kpi-value">{formatNumberId(overview.populasi.skrining7Hari)}</div>
        <p
          class="kpi-sub"
          class:trend-up={overview.populasi.tren7HariPersen > 0}
          class:trend-down={overview.populasi.tren7HariPersen < 0}
        >
          {trendText} · {formatNumberId(overview.populasi.totalSkrining)} total anonim
        </p>
      </article>

      <article class="glass-card kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Efisiensi Alur Skrining</span>
          <span class="kpi-icon sky" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="8.25" stroke="currentColor" stroke-width="1.8" />
              <path d="M12 7.75V12L15 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            </svg>
          </span>
        </div>
        <div class="kpi-value">{formatDurationLabel(overview.populasi.rataRataDurasiDetik)}</div>
        <p class="kpi-sub">
          {#if overview.populasi.rataRataDurasiDetik > 0 && overview.populasi.rataRataDurasiDetik <= 90}
            Sesuai target ringkas (maks 90 dtk) ·
          {/if}
          {overview.populasi.persentaseKelompokRentan.toLocaleString('id-ID')}% kelompok rentan
        </p>
      </article>

      <article class="glass-card kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Deteksi Tanda Bahaya</span>
          <span class="kpi-icon danger" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="M12 4.25L20.5 19H3.5L12 4.25Z"
                stroke="currentColor"
                stroke-width="1.85"
                stroke-linejoin="round"
              />
              <path d="M12 9.5V13.5" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" />
              <circle cx="12" cy="16.25" r="0.95" fill="currentColor" />
            </svg>
          </span>
        </div>
        <div class="kpi-value">{overview.populasi.persentaseTandaBahaya.toLocaleString('id-ID')}%</div>
        <p class="kpi-sub">
          {formatNumberId(overview.populasi.kasusBahaya7Hari)} kasus minggu ini ·
          {formatNumberId(overview.populasi.kasusLewatiSetelahBahaya)} lanjut cepat ke IGD
        </p>
      </article>
    </div>

    <!-- Baris Utama 2 Kolom: Tren 7 Hari & Kesehatan Basis Pengetahuan -->
    <div class="main-grid">
      <article class="glass-card panel">
        <div class="panel-head">
          <div>
            <h3>Tren Skrining Masyarakat (7 Hari)</h3>
            <p class="panel-sub">Data agregat anonim untuk mengevaluasi arah rujukan ke faskes terdekat.</p>
          </div>
          <span class="meta-chip">{formatNumberId(overview.populasi.skriningHariIni)} hari ini</span>
        </div>

        {#if activeDayDetail}
          <div class="chart-readout">
            <strong>{activeDayDetail.labelHari}: {formatNumberId(activeDayDetail.total)} sesi</strong>
            <div class="readout-pills">
              <span class="rp"><i class="dot darurat"></i>{activeDayDetail.darurat} Darurat</span>
              <span class="rp"><i class="dot konsultasi"></i>{activeDayDetail.konsultasi} Konsultasi</span>
              <span class="rp"><i class="dot mandiri"></i>{activeDayDetail.mandiri} Mandiri</span>
            </div>
          </div>
        {/if}

        <div class="chart-wrap" role="img" aria-label="Grafik batang bertumpuk jumlah skrining 7 hari terakhir">
          <svg viewBox="0 0 420 176" class="trend-svg">
            <line x1="12" y1="20" x2="408" y2="20" class="grid-line" />
            <line x1="12" y1="80" x2="408" y2="80" class="grid-line" />
            <line x1="12" y1="140" x2="408" y2="140" class="axis-line" />

            {#each overview.populasi.trenHarian as day, idx (day.tanggal)}
              {@const slotW = 396 / 7}
              {@const barW = 30}
              {@const x = 12 + idx * slotW + (slotW - barW) / 2}
              {@const scale = 116 / maxDailyTotal}
              {@const hMandiri = day.mandiri * scale}
              {@const hKonsul = day.konsultasi * scale}
              {@const hDarurat = day.darurat * scale}
              {@const yMandiri = 140 - hMandiri}
              {@const yKonsul = yMandiri - hKonsul}
              {@const yDarurat = yKonsul - hDarurat}
              {@const isActive = hoveredDayIdx === idx || (hoveredDayIdx === null && idx === 6)}
              <g
                class="bar-group"
                class:active={isActive}
                role="button"
                tabindex="0"
                aria-label={`${day.labelHari}: ${day.total} sesi`}
                onmouseenter={() => (hoveredDayIdx = idx)}
                onmouseleave={() => (hoveredDayIdx = null)}
                onfocus={() => (hoveredDayIdx = idx)}
                onclick={() => (hoveredDayIdx = idx)}
                onkeydown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    hoveredDayIdx = idx;
                  }
                }}
              >
                <rect x={12 + idx * slotW} y="14" width={slotW} height="128" rx="10" class="bar-hit" />
                {#if day.total === 0}
                  <rect x={x} y="136" width={barW} height="4" rx="2" class="bar-empty" />
                {:else}
                  {#if hMandiri > 0}
                    <rect x={x} y={yMandiri} width={barW} height={Math.max(hMandiri, 3)} rx="4" class="bar-mandiri" />
                  {/if}
                  {#if hKonsul > 0}
                    <rect x={x} y={yKonsul} width={barW} height={Math.max(hKonsul, 3)} rx="4" class="bar-konsultasi" />
                  {/if}
                  {#if hDarurat > 0}
                    <rect x={x} y={yDarurat} width={barW} height={Math.max(hDarurat, 3)} rx="4" class="bar-darurat" />
                  {/if}
                {/if}
                <text x={x + barW / 2} y="160" text-anchor="middle" class="bar-label">
                  {day.labelHari.split(' ')[0]}
                </text>
              </g>
            {/each}
          </svg>
        </div>

        <div class="dist-box">
          <div class="dist-head">
            <span>Distribusi Arah Rujukan Pasien</span>
            <span class="dist-meta">{formatNumberId(overview.populasi.totalSkrining)} sesi total</span>
          </div>
          <div class="stacked-bar" aria-hidden="true">
            {#if hasTriageDist}
              {#if overview.populasi.distribusiPenanganan.darurat.persen > 0}
                <span class="seg darurat" style={`width: ${overview.populasi.distribusiPenanganan.darurat.persen}%`}></span>
              {/if}
              {#if overview.populasi.distribusiPenanganan.konsultasi.persen > 0}
                <span class="seg konsultasi" style={`width: ${overview.populasi.distribusiPenanganan.konsultasi.persen}%`}></span>
              {/if}
              {#if overview.populasi.distribusiPenanganan.mandiri.persen > 0}
                <span class="seg mandiri" style={`width: ${overview.populasi.distribusiPenanganan.mandiri.persen}%`}></span>
              {/if}
            {:else}
              <span class="seg empty" style="width: 100%"></span>
            {/if}
          </div>
          <div class="dist-legend">
            <div>
              <i class="dot darurat"></i>
              <strong>Segera ke IGD / Gawat Darurat</strong>
              <span>{overview.populasi.distribusiPenanganan.darurat.jumlah} ({overview.populasi.distribusiPenanganan.darurat.persen}%)</span>
            </div>
            <div>
              <i class="dot konsultasi"></i>
              <strong>Kunjungi Dokter / Klinik Terdekat</strong>
              <span>{overview.populasi.distribusiPenanganan.konsultasi.jumlah} ({overview.populasi.distribusiPenanganan.konsultasi.persen}%)</span>
            </div>
            <div>
              <i class="dot mandiri"></i>
              <strong>Perawatan Mandiri &amp; Edukasi</strong>
              <span>{overview.populasi.distribusiPenanganan.mandiri.jumlah} ({overview.populasi.distribusiPenanganan.mandiri.persen}%)</span>
            </div>
          </div>
        </div>
      </article>

      <article class="glass-card panel">
        <div class="panel-head">
          <div>
            <h3>Kesehatan Basis Pengetahuan</h3>
            <p class="panel-sub">Komponen aktif yang tersinkron langsung ke aplikasi Android.</p>
          </div>
          <button type="button" class="link-btn" onclick={() => onNavigate('validasi')}>
            Versi &amp; Validasi
          </button>
        </div>

        <div class="kb-metrics-grid">
          <div class="kb-tile">
            <strong>{overview.tataKelola.jumlahPertanyaan}</strong>
            <span>Pertanyaan Aktif</span>
          </div>
          <div class="kb-tile">
            <strong>{overview.tataKelola.jumlahTandaBahaya}</strong>
            <span>Tanda Bahaya</span>
          </div>
          <div class="kb-tile">
            <strong>{overview.tataKelola.jumlahAturan}</strong>
            <span>Logika Aturan</span>
          </div>
          <div class="kb-tile">
            <strong>{overview.tataKelola.jumlahPanduanEdukasi}</strong>
            <span>Panduan Edukasi</span>
          </div>
        </div>

        <div class="pathway-pill-bar">
          <span><strong>{overview.tataKelola.jumlahJalurAktif}</strong> jalur keluhan adaptif aktif</span>
          <span>Diperbarui {formatWibTimestamp(overview.tataKelola.terakhirDiperbarui)}</span>
        </div>

        {#if overview.tataKelola.drafTerbuka}
          {@const d = overview.tataKelola.drafTerbuka}
          <div class="workflow-box">
            <div class="wf-head">
              <strong>
                {#if d.status === 'VALIDATED'}
                  Versi {d.versi} Menunggu Publikasi Admin
                {:else if d.butuhValidasiSaya}
                  Versi {d.versi} Siap Divalidasi Anda
                {:else}
                  Draf Versi {d.versi} Sedang Berjalan
                {/if}
              </strong>
              <span class="soft-pill" class:accent={d.status === 'DRAFT'} class:ok={d.status === 'VALIDATED'}>
                {d.status === 'VALIDATED' ? 'Tervalidasi' : 'Draf'}
              </span>
            </div>

            <div class="wf-steps">
              <div class="wf-dot-step done"><span>1</span>Susun</div>
              <div class="wf-dot-step" class:done={d.ujiKeamananLulus}><span>2</span>Uji Aman</div>
              <div class="wf-dot-step" class:done={d.status === 'VALIDATED'}><span>3</span>Validasi</div>
              <div class="wf-dot-step"><span>4</span>Terbit</div>
            </div>

            <p class="wf-meta">
              Penyusun: {d.penyusun.length > 0 ? d.penyusun.join(', ') : 'Belum ada perubahan'}
              {#if d.sensitivitasBahaya !== null}
                · Bahaya {d.sensitivitasBahaya}% · Ketepatan {d.ketepatanPenanganan}%
              {/if}
            </p>
          </div>
        {:else}
          <div class="workflow-box clean">
            <strong>Semua isi skrining &amp; edukasi tersinkron</strong>
            <p class="wf-meta">
              Tidak ada draf terbuka saat ini. Buka Manajemen Skrining bila Anda ingin menyusun pembaruan pertanyaan,
              logika, atau panduan edukasi versi berikutnya.
            </p>
          </div>
        {/if}

        <div class="panel-cta-row">
          <button type="button" class="btn-glass wide" onclick={() => onNavigate('validasi')}>
            Riwayat Versi
          </button>
          <button type="button" class="btn-primary wide" onclick={() => onNavigate('studio')}>
            Sunting Pertanyaan
          </button>
        </div>
      </article>
    </div>

    <!-- Baris Analitik Klinis 3 Kolom -->
    <div class="analytics-grid">
      <!-- Kartu 1: Peta Dugaan Kondisi & Jalur Keluhan -->
      <article class="glass-card panel">
        <div class="panel-head">
          <div>
            <h3>Dugaan &amp; Jalur Keluhan Tersering</h3>
            <p class="panel-sub">Dasar prioritas pengembangan materi edukasi pasien.</p>
          </div>
        </div>

        {#if overview.populasi.distribusiDugaan.length === 0}
          <p class="empty-inline">Belum ada data skrining untuk menampilkan peta dugaan.</p>
        {:else}
          <ul class="metric-bars">
            {#each overview.populasi.distribusiDugaan as row (row.nama)}
              <li>
                <div class="mb-top">
                  <span class="mb-label">{row.nama}</span>
                  <span class="mb-num">
                    {row.persen}%
                    {#if row.rataKeyakinanPersen !== null}
                      · Keyakinan {row.rataKeyakinanPersen}%
                    {/if}
                  </span>
                </div>
                <div class="mb-track">
                  <span class="mb-fill primary" style={`width: ${Math.max(4, row.persen)}%`}></span>
                </div>
              </li>
            {/each}
          </ul>
        {/if}

        {#if overview.populasi.distribusiKeluhan.length > 0}
          <div class="sub-block">
            <h4>Distribusi Jalur Keluhan</h4>
            <div class="chip-wrap">
              {#each overview.populasi.distribusiKeluhan as item (item.label)}
                <span class="stat-chip">
                  {item.label} <strong>{item.persen}%</strong>
                </span>
              {/each}
            </div>
          </div>
        {/if}
      </article>

      <!-- Kartu 2: Tanda Bahaya, Gejala, & Lokasi Nyeri -->
      <article class="glass-card panel">
        <div class="panel-head">
          <div>
            <h3>Tanda Bahaya &amp; Lokasi Nyeri</h3>
            <p class="panel-sub">Membantu mengevaluasi ketajaman pertanyaan skrining.</p>
          </div>
        </div>

        {#if overview.populasi.tandaBahayaTersering.length > 0}
          <div class="sub-block top-tight">
            <h4>Tanda Bahaya Teratas</h4>
            <ul class="metric-bars compact">
              {#each overview.populasi.tandaBahayaTersering as row (row.label)}
                <li>
                  <div class="mb-top">
                    <span class="mb-label">{row.label}</span>
                    <span class="mb-num danger">{row.jumlah}x</span>
                  </div>
                  <div class="mb-track">
                    <span class="mb-fill danger" style={`width: ${Math.max(6, row.persenDariBahaya)}%`}></span>
                  </div>
                </li>
              {/each}
            </ul>
          </div>
        {:else}
          <p class="empty-inline">Belum ada tanda bahaya darurat yang terpicu.</p>
        {/if}

        {#if overview.populasi.lokasiNyeriTersering.length > 0}
          <div class="sub-block">
            <h4>Sebaran Lokasi Nyeri Perut</h4>
            <div class="chip-wrap">
              {#each overview.populasi.lokasiNyeriTersering as loc (loc.label)}
                <span class="stat-chip neutral">
                  {loc.label} <strong>{loc.jumlah}</strong>
                </span>
              {/each}
            </div>
          </div>
        {/if}

        {#if overview.populasi.gejalaTersering.length > 0}
          <div class="sub-block">
            <h4>Gejala Pendukung Tersering</h4>
            <ul class="simple-list">
              {#each overview.populasi.gejalaTersering.slice(0, 4) as sym (sym.label)}
                <li>
                  <span>{sym.label}</span>
                  <strong>{sym.persen}%</strong>
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      </article>

      <!-- Kartu 3: Aturan Paling Sering Terpicu & Aktivitas Pakar -->
      <article class="glass-card panel">
        <div class="panel-head">
          <div>
            <h3>Aturan Aktif &amp; Aktivitas Anda</h3>
            <p class="panel-sub">Ringkasan kinerja logika dan jejak pengelolaan terbaru.</p>
          </div>
        </div>

        {#if overview.populasi.aturanTersering.length > 0}
          <div class="sub-block top-tight">
            <h4>Logika Paling Sering Terpicu</h4>
            <ul class="rule-hit-list">
              {#each overview.populasi.aturanTersering.slice(0, 4) as rh (`${rh.label}-${rh.jenisLabel}`)}
                <li>
                  <div class="rh-copy">
                    <strong>{rh.label}</strong>
                    <span>{rh.jenisLabel}</span>
                  </div>
                  <span class="rh-count">{rh.persen}%</span>
                </li>
              {/each}
            </ul>
          </div>
        {:else}
          <p class="empty-inline">Belum ada jejak aturan yang tercatat dari sesi skrining.</p>
        {/if}

        <div class="sub-block">
          <h4>Aktivitas Pengelolaan Terkini</h4>
          {#if overview.aktivitasTerbaru.length === 0}
            <p class="empty-inline">Belum ada aktivitas tercatat.</p>
          {:else}
            <ul class="activity-list">
              {#each overview.aktivitasTerbaru.slice(0, 4) as act (act.id)}
                <li>
                  <span class="act-dot" aria-hidden="true"></span>
                  <div class="act-copy">
                    <strong>{act.aksi}</strong>
                    <span>{formatAuditWibTime(act.waktu)}</span>
                  </div>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      </article>
    </div>
  {/if}
</section>

<style>
  .overview-shell {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .glass-card {
    background: var(--screna-glass-card);
    backdrop-filter: saturate(1.8) blur(18px);
    -webkit-backdrop-filter: saturate(1.8) blur(18px);
    border: 1px solid var(--screna-glass-border);
    box-shadow: var(--screna-glass-specular), var(--screna-shadow-sm);
    border-radius: 22px;
  }

  .hero-card {
    padding: 1.45rem 1.6rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1.25rem 1.5rem;
    flex-wrap: wrap;
  }

  .hero-copy {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    min-width: 0;
    flex: 1;
  }

  .hero-pills {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .soft-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.22rem 0.68rem;
    border-radius: 999px;
    background: var(--screna-surface-2);
    color: var(--screna-text-secondary);
    font-size: 0.74rem;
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

  .sync-stamp {
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .hero-copy h2 {
    margin: 0;
    font-size: 1.48rem;
    font-weight: 800;
    letter-spacing: -0.03em;
    color: var(--screna-text);
  }

  .hero-sub {
    margin: 0;
    font-size: 0.87rem;
    color: var(--screna-text-secondary);
    max-width: 68ch;
    line-height: 1.45;
  }

  .hero-actions {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
  }

  .btn-primary,
  .btn-glass {
    min-height: 40px;
    padding: 0.5rem 1.15rem;
    border-radius: 999px;
    font: 700 0.84rem/1 var(--screna-font);
    cursor: pointer;
    white-space: nowrap;
    transition: transform 0.12s ease, opacity 0.15s ease, background-color 0.15s ease;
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
    box-shadow: var(--screna-glass-specular);
  }

  .btn-primary:active,
  .btn-glass:active,
  .gb-btn:active {
    transform: scale(0.97);
  }

  .btn-primary:disabled,
  .btn-glass:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .btn-primary.wide,
  .btn-glass.wide {
    flex: 1;
    justify-content: center;
  }

  .glass-alert,
  .glass-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.85rem 1.25rem;
    flex-wrap: wrap;
    padding: 0.95rem 1.25rem;
    border-radius: 18px;
    backdrop-filter: saturate(1.7) blur(16px);
    -webkit-backdrop-filter: saturate(1.7) blur(16px);
    border: 1px solid var(--screna-glass-border);
    box-shadow: var(--screna-glass-specular);
  }

  .glass-alert.bad {
    background: var(--t1-latar);
    border-color: var(--t1-garis);
    color: var(--t1-teks);
    font-size: 0.86rem;
    font-weight: 600;
  }

  .retry-pill {
    border: 1px solid currentColor;
    background: var(--screna-surface);
    color: inherit;
    border-radius: 999px;
    padding: 0.35rem 0.85rem;
    font: 700 0.8rem var(--screna-font);
    cursor: pointer;
  }

  .glass-banner.info {
    background: var(--screna-accent-soft);
    border-color: var(--screna-accent-border);
    color: var(--nila-gelap);
  }

  .glass-banner.warn {
    background: var(--t2-latar);
    border-color: var(--t2-garis);
    color: var(--t2-teks);
  }

  .glass-banner.neutral {
    background: var(--screna-glass-card);
    color: var(--screna-text);
  }

  .gb-copy {
    display: flex;
    flex-direction: column;
    gap: 0.16rem;
    font-size: 0.83rem;
  }

  .gb-copy strong {
    font-size: 0.9rem;
    font-weight: 800;
  }

  .gb-copy span {
    opacity: 0.9;
  }

  .gb-btn {
    border: none;
    border-radius: 999px;
    padding: 0.48rem 1.05rem;
    background: var(--screna-primary-gradient);
    color: #ffffff;
    font: 700 0.8rem/1 var(--screna-font);
    cursor: pointer;
    white-space: nowrap;
  }

  .gb-btn.warn {
    background: var(--screna-surface);
    color: var(--t2-teks);
    border: 1px solid var(--t2-garis);
  }

  .gb-btn.neutral {
    background: var(--screna-surface);
    color: var(--screna-text);
    border: 1px solid var(--screna-border);
  }

  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 1rem;
  }

  .kpi-card {
    padding: 1.2rem 1.3rem;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 0.72rem;
    min-height: 144px;
  }

  .kpi-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.65rem;
  }

  .kpi-label {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
    line-height: 1.35;
  }

  .kpi-icon {
    width: 36px;
    height: 36px;
    border-radius: 12px;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .kpi-icon svg {
    width: 19px;
    height: 19px;
  }

  .kpi-icon.sky {
    background: var(--screna-accent-bg);
    color: var(--screna-primary);
  }

  .kpi-icon.ok {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .kpi-icon.danger {
    background: var(--t1-latar);
    color: var(--t1);
  }

  .kpi-value {
    font-size: 1.78rem;
    font-weight: 800;
    letter-spacing: -0.03em;
    color: var(--screna-text);
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }

  .kpi-sub {
    margin: 0;
    font-size: 0.79rem;
    color: var(--screna-text-secondary);
    line-height: 1.4;
    font-variant-numeric: tabular-nums;
  }

  .kpi-sub.trend-up {
    color: var(--t3-teks);
    font-weight: 600;
  }

  .kpi-sub.trend-down {
    color: var(--t2-teks);
    font-weight: 600;
  }

  .main-grid {
    display: grid;
    grid-template-columns: 1.25fr 1fr;
    gap: 1.1rem;
    align-items: stretch;
  }

  .analytics-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.1rem;
    align-items: stretch;
  }

  .panel {
    padding: 1.3rem 1.4rem;
    display: flex;
    flex-direction: column;
    gap: 0.95rem;
    min-width: 0;
  }

  .panel-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .panel-head h3 {
    margin: 0 0 0.16rem;
    font-size: 1rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--screna-text);
  }

  .panel-sub {
    margin: 0;
    font-size: 0.79rem;
    color: var(--screna-text-secondary);
  }

  .meta-chip {
    padding: 0.22rem 0.65rem;
    border-radius: 999px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    color: var(--screna-text-secondary);
    font-size: 0.74rem;
    font-weight: 700;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .link-btn {
    border: none;
    background: none;
    color: var(--screna-primary);
    font: 700 0.8rem/1.2 var(--screna-font);
    cursor: pointer;
    white-space: nowrap;
    padding: 0;
  }

  .chart-readout {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 0.9rem;
    flex-wrap: wrap;
    padding: 0.62rem 0.9rem;
    border-radius: 14px;
    background: var(--screna-surface-2);
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
  }

  .readout-pills {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    flex-wrap: wrap;
  }

  .rp {
    display: inline-flex;
    align-items: center;
    gap: 0.34rem;
    color: var(--screna-text-secondary);
    font-weight: 600;
  }

  .trend-svg {
    width: 100%;
    height: auto;
    display: block;
  }

  .grid-line {
    stroke: var(--garis-lembut);
    stroke-dasharray: 4 4;
  }

  .axis-line {
    stroke: var(--screna-border);
  }

  .bar-group {
    cursor: pointer;
  }

  .bar-hit {
    fill: transparent;
    transition: fill 0.15s ease;
  }

  .bar-group.active .bar-hit,
  .bar-group:hover .bar-hit {
    fill: var(--screna-accent-soft);
  }

  .bar-empty { fill: var(--screna-border); }
  .bar-mandiri { fill: var(--t3); }
  .bar-konsultasi { fill: var(--t2); }
  .bar-darurat { fill: var(--t1); }

  .bar-label {
    fill: var(--screna-text-secondary);
    font-family: var(--screna-font);
    font-size: 11px;
    font-weight: 600;
  }

  .bar-group.active .bar-label {
    fill: var(--screna-text);
    font-weight: 800;
  }

  .dist-box {
    display: flex;
    flex-direction: column;
    gap: 0.62rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--garis-lembut);
    margin-top: auto;
  }

  .dist-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.79rem;
    font-weight: 700;
  }

  .dist-meta {
    font-weight: 600;
    color: var(--screna-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .stacked-bar {
    display: flex;
    width: 100%;
    height: 10px;
    border-radius: 999px;
    overflow: hidden;
    background: var(--screna-surface-2);
    gap: 2px;
  }

  .seg { display: block; height: 100%; }
  .seg.darurat { background: var(--t1); }
  .seg.konsultasi { background: var(--t2); }
  .seg.mandiri { background: var(--t3); }
  .seg.empty { background: var(--screna-border); }

  .dist-legend {
    display: flex;
    flex-direction: column;
    gap: 0.36rem;
    font-size: 0.79rem;
    font-variant-numeric: tabular-nums;
  }

  .dist-legend div {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    color: var(--screna-text-secondary);
  }

  .dist-legend strong {
    color: var(--screna-text);
    margin-right: auto;
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    display: inline-block;
    flex-shrink: 0;
  }

  .dot.darurat { background: var(--t1); }
  .dot.konsultasi { background: var(--t2); }
  .dot.mandiri { background: var(--t3); }

  .kb-metrics-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.65rem;
  }

  .kb-tile {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 16px;
    padding: 0.85rem 0.95rem;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    font-variant-numeric: tabular-nums;
  }

  .kb-tile strong {
    font-size: 1.45rem;
    font-weight: 800;
    color: var(--screna-text);
    line-height: 1.1;
  }

  .kb-tile span {
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
  }

  .pathway-pill-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
    font-size: 0.77rem;
    color: var(--screna-text-secondary);
  }

  .pathway-pill-bar strong {
    color: var(--screna-text);
  }

  .workflow-box {
    background: var(--screna-accent-soft);
    border: 1px solid var(--screna-accent-border);
    border-radius: 16px;
    padding: 0.95rem 1.05rem;
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }

  .workflow-box.clean {
    background: var(--screna-surface-2);
    border-color: var(--screna-border);
  }

  .wf-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.86rem;
  }

  .wf-steps {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.4rem;
  }

  .wf-dot-step {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
    font-size: 0.71rem;
    font-weight: 700;
    color: var(--screna-text-secondary);
  }

  .wf-dot-step span {
    width: 24px;
    height: 24px;
    border-radius: 999px;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    display: grid;
    place-items: center;
    font-size: 0.72rem;
    font-weight: 800;
  }

  .wf-dot-step.done {
    color: var(--nila-gelap);
  }

  .wf-dot-step.done span {
    background: var(--screna-primary);
    border-color: var(--screna-primary);
    color: #ffffff;
  }

  .wf-meta {
    margin: 0;
    font-size: 0.78rem;
    color: var(--screna-text-secondary);
    line-height: 1.45;
  }

  .panel-cta-row {
    margin-top: auto;
    display: flex;
    gap: 0.55rem;
  }

  .metric-bars {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.72rem;
  }

  .metric-bars.compact {
    gap: 0.58rem;
  }

  .mb-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.65rem;
    margin-bottom: 0.25rem;
    font-size: 0.81rem;
  }

  .mb-label {
    color: var(--screna-text);
    font-weight: 600;
  }

  .mb-num {
    color: var(--screna-text-secondary);
    font-size: 0.75rem;
    font-weight: 700;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .mb-num.danger {
    color: var(--t1-teks);
  }

  .mb-track {
    height: 7px;
    border-radius: 999px;
    background: var(--screna-surface-2);
    overflow: hidden;
  }

  .mb-fill {
    display: block;
    height: 100%;
    border-radius: 999px;
  }

  .mb-fill.primary {
    background: var(--screna-primary-gradient);
  }

  .mb-fill.danger {
    background: var(--t1);
  }

  .sub-block {
    padding-top: 0.75rem;
    border-top: 1px solid var(--garis-lembut);
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .sub-block.top-tight {
    padding-top: 0;
    border-top: none;
  }

  .sub-block h4 {
    margin: 0;
    font-size: 0.74rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--screna-text-secondary);
  }

  .chip-wrap {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .stat-chip {
    padding: 0.28rem 0.68rem;
    border-radius: 999px;
    background: var(--screna-accent-soft);
    border: 1px solid var(--screna-accent-border);
    color: var(--screna-text);
    font-size: 0.75rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .stat-chip strong {
    color: var(--nila-gelap);
    margin-left: 0.2rem;
  }

  .stat-chip.neutral {
    background: var(--screna-surface-2);
    border-color: var(--screna-border);
  }

  .simple-list,
  .rule-hit-list,
  .activity-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .simple-list li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
  }

  .simple-list strong {
    color: var(--screna-primary);
  }

  .rule-hit-list li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    padding: 0.55rem 0.72rem;
    border-radius: 12px;
    background: var(--screna-surface-2);
  }

  .rh-copy {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    min-width: 0;
  }

  .rh-copy strong {
    font-size: 0.8rem;
    color: var(--screna-text);
  }

  .rh-copy span {
    font-size: 0.72rem;
    color: var(--screna-text-secondary);
  }

  .rh-count {
    font-size: 0.78rem;
    font-weight: 800;
    color: var(--nila-gelap);
    background: var(--screna-accent-bg);
    padding: 0.18rem 0.55rem;
    border-radius: 999px;
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
  }

  .activity-list li {
    display: flex;
    align-items: flex-start;
    gap: 0.55rem;
  }

  .act-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: var(--screna-primary);
    margin-top: 0.36rem;
    flex-shrink: 0;
  }

  .act-copy {
    display: flex;
    flex-direction: column;
    gap: 0.08rem;
    min-width: 0;
  }

  .act-copy strong {
    font-size: 0.79rem;
    color: var(--screna-text);
    line-height: 1.3;
  }

  .act-copy span {
    font-size: 0.72rem;
    color: var(--screna-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .empty-inline {
    margin: 0;
    font-size: 0.81rem;
    color: var(--screna-text-secondary);
  }

  .skeleton { pointer-events: none; }
  .sk { border-radius: 8px; background: var(--screna-surface-2); }
  .sk.short { width: 48%; height: 14px; }
  .sk.big { width: 42%; height: 32px; }
  .sk.med { width: 82%; height: 14px; }

  @media (max-width: 1200px) {
    .kpi-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .analytics-grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 980px) {
    .main-grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    .kpi-grid {
      grid-template-columns: 1fr;
    }
    .panel-cta-row {
      flex-direction: column;
    }
  }
</style>
