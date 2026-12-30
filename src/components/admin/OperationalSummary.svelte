<script lang="ts">
  import type { UserProfile } from '../../../shared/types';
  import { formatAuditWibTime } from '../../lib/adminAuditLog';
  import { formatNumberId, formatWibTimestamp, type AdminOperationalOverview } from '../../lib/adminOverview';
  import type { AdminSection } from './AdminSidebar.svelte';

  interface Props {
    user: UserProfile | null;
    overview: AdminOperationalOverview | null;
    loading: boolean;
    refreshing?: boolean;
    error: string | null;
    onRetry: () => void;
    onRefresh: () => void;
    onNavigate: (section: AdminSection) => void;
  }

  let {
    user,
    overview,
    loading,
    refreshing = false,
    error,
    onRetry,
    onRefresh,
    onNavigate,
  }: Props = $props();

  let hoveredDayIdx = $state<number | null>(null);

  const adminName = $derived(user?.nama ?? 'Admin Sistem');
  const updatedLabel = $derived(
    overview ? formatWibTimestamp(overview.updatedAt) : 'Memuat...'
  );

  const hasTriageData = $derived.by(() => {
    if (!overview) return false;
    return overview.triage.T1.count + overview.triage.T2.count + overview.triage.T3.count > 0;
  });

  const trend14 = $derived(overview?.skriningDetail?.trenHarian14Hari ?? []);
  const maxDailyTotal = $derived.by(() => {
    if (trend14.length === 0) return 4;
    return Math.max(...trend14.map((d) => d.total), 4);
  });

  const activeDay = $derived.by(() => {
    if (trend14.length === 0) return null;
    if (hoveredDayIdx !== null && trend14[hoveredDayIdx]) return trend14[hoveredDayIdx];
    return trend14[trend14.length - 1];
  });

  const genderTotal = $derived.by(() => {
    const g = overview?.penggunaDetail?.demografiGender;
    if (!g) return 0;
    return g.lakiLaki + g.perempuan + g.belumDiisi;
  });

  function formatDurationLabel(seconds: number): string {
    if (!seconds || seconds <= 0) return 'Belum tercatat';
    if (seconds < 60) return `${seconds} dtk`;
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return s > 0 ? `${m} mnt ${s} dtk` : `${m} menit`;
  }

  function pct(part: number, total: number): number {
    if (total <= 0) return 0;
    return Math.round((part / total) * 100);
  }

  function priorityLabel(p: 'tinggi' | 'sedang' | 'info'): string {
    if (p === 'tinggi') return 'Prioritas Tinggi';
    if (p === 'sedang') return 'Perlu Perhatian';
    return 'Wawasan Produk';
  }

  function csvCell(val: string | number): string {
    const s = String(val);
    if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function exportSummaryCsv() {
    if (!overview) return;
    const rows: Array<Array<string | number>> = [
      ['Bagian', 'Metrik', 'Nilai', 'Keterangan'],
      ['Ringkasan', 'Total Pengguna', overview.users.total, `${overview.users.anonim} pasien, ${overview.users.pakar} dokter, ${overview.users.admin} admin`],
      ['Ringkasan', 'Skrining 7 Hari', overview.skriningDetail?.tujuhHari ?? overview.screenings.total, `${overview.screenings.today} hari ini`],
      ['Ringkasan', 'Total Skrining Anonim', overview.screenings.total, `Rata-rata durasi ${overview.skriningDetail?.rataRataDurasiDetik ?? 0} detik`],
      ['Ringkasan', 'Persentase Tanda Bahaya', `${overview.redFlag.percentage}%`, `${overview.redFlag.totalCases} kasus total`],
      ['Ringkasan', 'Versi Konten Aktif', overview.tataKelola?.versiAktif ?? overview.kb?.publishedVersion ?? 1, `${overview.tataKelola?.jumlahPertanyaan ?? 0} pertanyaan, ${overview.tataKelola?.jumlahPanduanEdukasi ?? 0} panduan`],
      ['Penanganan', 'Gawat Darurat', `${overview.triage.T1.percentage}%`, `${overview.triage.T1.count} sesi`],
      ['Penanganan', 'Konsultasi Dokter', `${overview.triage.T2.percentage}%`, `${overview.triage.T2.count} sesi`],
      ['Penanganan', 'Perawatan Mandiri', `${overview.triage.T3.percentage}%`, `${overview.triage.T3.count} sesi`],
    ];
    for (const d of overview.skriningDetail?.trenHarian14Hari ?? []) {
      rows.push(['Tren 14 Hari', d.labelHari, d.total, `Darurat ${d.darurat}, Konsultasi ${d.konsultasi}, Mandiri ${d.mandiri}`]);
    }
    for (const k of overview.skriningDetail?.distribusiKeluhan ?? []) {
      rows.push(['Keluhan Utama', k.label, k.jumlah, `${k.persen}%`]);
    }
    for (const dg of overview.skriningDetail?.distribusiDugaan ?? []) {
      rows.push(['Dugaan Kondisi', dg.nama, dg.jumlah, `${dg.persen}%`]);
    }
    for (const age of overview.penggunaDetail?.demografiUsia ?? []) {
      rows.push(['Demografi Usia', age.kelompok, age.jumlah, `${age.persen}%`]);
    }
    for (const doc of overview.performaPakar ?? []) {
      rows.push(['Tim Dokter', doc.nama, doc.totalAktivitas, `${doc.versiDisusun} draf, ${doc.validasiSelesai} validasi (${doc.statusVerifikasi})`]);
    }
    const body = '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const a = document.createElement('a');
    a.href = url;
    a.download = `screna-ringkasan-admin-${stamp}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
</script>

<section class="command-shell" aria-labelledby="admin-home-title">
  <!-- Hero Ringkas Apple Liquid Glass -->
  <header class="glass-card hero-card">
    <div class="hero-copy">
      <div class="hero-pills">
        <span class="soft-pill accent">Administrator Sistem</span>
        {#if overview?.tataKelola}
          <span class="soft-pill ok">Versi {overview.tataKelola.versiAktif} Aktif di Aplikasi</span>
        {/if}
        {#if overview?.kesehatanPlatform}
          <span class="soft-pill neutral">
            {overview.kesehatanPlatform.modeDatabase === 'postgres' ? 'Database Utama' : 'Penyimpanan Lokal'}
          </span>
        {/if}
        <span class="sync-stamp">Diperbarui {updatedLabel}</span>
      </div>
      <h2 id="admin-home-title">Pusat Kendali Screna, {adminName}</h2>
      <p class="hero-sub">
        Pantau kesehatan ekosistem pasien dan tim dokter, evaluasi tren skrining agregat anonim, serta arahkan
        pembaruan konten berdasarkan data nyata.
      </p>
    </div>

    <div class="hero-actions">
      <button type="button" class="btn-glass" disabled={loading || refreshing} onclick={onRefresh}>
        {refreshing ? 'Menyegarkan...' : 'Segarkan Data'}
      </button>
      <button type="button" class="btn-glass" disabled={!overview} onclick={exportSummaryCsv}>
        Ekspor Ringkasan
      </button>
      <button type="button" class="btn-glass accent" onclick={() => onNavigate('kb')}>
        Tinjau Konten Dokter
      </button>
      <button type="button" class="btn-primary" onclick={() => onNavigate('pengguna')}>
        Kelola Tim Dokter
      </button>
    </div>
  </header>

  {#if error && !overview}
    <div class="glass-alert bad" role="alert">
      <span>{error}</span>
      <button type="button" class="retry-pill" onclick={onRetry}>Muat ulang</button>
    </div>
  {:else if loading && !overview}
    <div class="kpi-grid" aria-busy="true" aria-label="Memuat pusat kendali Admin">
      {#each [1, 2, 3, 4] as item (item)}
        <div class="glass-card kpi-card skeleton">
          <div class="sk short"></div>
          <div class="sk big"></div>
          <div class="sk med"></div>
        </div>
      {/each}
    </div>
  {:else if overview}
    <!-- Banner Antrean Prioritas Kondisional (0 garis pinggir warna) -->
    {#if overview.tataKelola?.antreanRilis?.status === 'VALIDATED'}
      <div class="glass-banner info" role="region" aria-label="Pembaruan dokter siap terbit">
        <div class="gb-copy">
          <strong>Pembaruan konten versi {overview.tataKelola.antreanRilis.versi} siap diterbitkan ke aplikasi pasien</strong>
          <span>
            Sudah lulus uji keamanan dan divalidasi silang oleh {overview.tataKelola.antreanRilis.validatorNama ?? 'dokter pakar lain'}.
            Tinjau perubahannya sebelum menyetujui rilis.
          </span>
        </div>
        <button type="button" class="gb-btn" onclick={() => onNavigate('kb')}>
          Tinjau &amp; Terbitkan
        </button>
      </div>
    {/if}

    {#if (overview.users.pendingPakar ?? 0) > 0}
      <div class="glass-banner warn" role="region" aria-label="Verifikasi STR dokter">
        <div class="gb-copy">
          <strong>{overview.users.pendingPakar} akun dokter menunggu verifikasi STR</strong>
          <span>Setujui atau tinjau kredensial agar dokter dapat berkontribusi pada penyusunan dan validasi skrining.</span>
        </div>
        <button type="button" class="gb-btn warn" onclick={() => onNavigate('pengguna')}>
          Verifikasi Sekarang
        </button>
      </div>
    {/if}

    <!-- 4 Kartu KPI Eksekutif -->
    <div class="kpi-grid">
      <article class="glass-card kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Ekosistem Pengguna</span>
          <span class="kpi-icon sky" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <circle cx="9.5" cy="8.25" r="3.2" stroke="currentColor" stroke-width="1.8" />
              <path d="M3.75 18.75C3.75 15.9 6.3 13.8 9.5 13.8C12.7 13.8 15.25 15.9 15.25 18.75" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              <circle cx="16.8" cy="9.25" r="2.2" stroke="currentColor" stroke-width="1.7" />
              <path d="M16.8 14C18.9 14 20.3 15.4 20.3 17.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
            </svg>
          </span>
        </div>
        <div class="kpi-value">{formatNumberId(overview.users.total)}</div>
        <p class="kpi-sub">
          {formatNumberId(overview.users.anonim)} pasien · {formatNumberId(overview.penggunaDetail?.pakarTerverifikasi ?? overview.users.pakar)} dokter aktif ·
          {formatNumberId(overview.users.admin)} admin
        </p>
      </article>

      <article class="glass-card kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Volume &amp; Efisiensi Skrining</span>
          <span class="kpi-icon sky" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M4 13H7.5L10 6.5L13.5 17.5L16 13H20" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
        </div>
        <div class="kpi-value">{formatNumberId(overview.skriningDetail?.tujuhHari ?? overview.screenings.total)}</div>
        <p class="kpi-sub">
          7 hari terakhir · {formatNumberId(overview.screenings.today)} hari ini · rata-rata
          {formatDurationLabel(overview.skriningDetail?.rataRataDurasiDetik ?? 0)}
        </p>
      </article>

      <article class="glass-card kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Keselamatan &amp; Tanda Bahaya</span>
          <span class="kpi-icon danger" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M12 4.25L20.5 19H3.5L12 4.25Z" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" />
              <path d="M12 9.5V13.5" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" />
              <circle cx="12" cy="16.25" r="0.95" fill="currentColor" />
            </svg>
          </span>
        </div>
        <div class="kpi-value">{overview.redFlag.percentage.toLocaleString('id-ID')}%</div>
        <p class="kpi-sub">
          {formatNumberId(overview.redFlag.totalCases)} kasus total ·
          {(overview.skriningDetail?.persentaseKelompokRentan ?? 0).toLocaleString('id-ID')}% kelompok rentan
        </p>
      </article>

      <article class="glass-card kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Konten Aktif di Aplikasi</span>
          <span class="kpi-icon ok" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M12 3.25L18.5 5.8V10.9C18.5 15.1 15.7 18.75 12 20C8.3 18.75 5.5 15.1 5.5 10.9V5.8L12 3.25Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
              <path d="M9.1 11.9L11.1 13.9L15.1 9.9" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
        </div>
        <div class="kpi-value">Versi {overview.tataKelola?.versiAktif ?? overview.kb?.publishedVersion ?? 1}</div>
        <p class="kpi-sub">
          {overview.tataKelola?.jumlahPertanyaan ?? overview.kb?.symptomsCount ?? 0} pertanyaan ·
          {overview.tataKelola?.jumlahPenyakit ?? 5} penyakit ·
          {overview.tataKelola?.jumlahPanduanEdukasi ?? 15} panduan
        </p>
      </article>
    </div>

    <!-- Panel Rekomendasi Arah Pembaruan Produk -->
    {#if overview.rekomendasiPembaruan && overview.rekomendasiPembaruan.length > 0}
      <article class="glass-card panel">
        <div class="panel-head">
          <div>
            <h3>Rekomendasi Arah Pembaruan Selanjutnya</h3>
            <p class="panel-sub">Disusun otomatis dari pola penggunaan, keamanan sistem, dan antrean konten saat ini.</p>
          </div>
          <span class="meta-chip">{overview.rekomendasiPembaruan.length} wawasan aktif</span>
        </div>

        <div class="rec-grid">
          {#each overview.rekomendasiPembaruan as rec (rec.judul)}
            <div class="rec-card">
              <div class="rec-top">
                <span class={`prio-pill ${rec.prioritas}`}>{priorityLabel(rec.prioritas)}</span>
                <span class="rec-cat">{rec.kategori}</span>
              </div>
              <strong>{rec.judul}</strong>
              <p>{rec.alasan}</p>
              <button type="button" class="rec-action" onclick={() => onNavigate(rec.targetMenu)}>
                {rec.aksiLabel}
              </button>
            </div>
          {/each}
        </div>
      </article>
    {/if}

    <!-- Grid 2 Kolom: Tren 14 Hari & Demografi Pengguna -->
    <div class="two-col-grid">
      <article class="glass-card panel">
        <div class="panel-head">
          <div>
            <h3>Tren Skrining 14 Hari &amp; Arah Penanganan</h3>
            <p class="panel-sub">Data agregat harian. Arahkan kursor ke batang grafik untuk rincian.</p>
          </div>
          <span class="meta-chip">{formatNumberId(overview.screenings.total)} total sesi</span>
        </div>

        {#if activeDay}
          <div class="chart-readout">
            <strong>{activeDay.labelHari}: {formatNumberId(activeDay.total)} sesi</strong>
            <div class="readout-pills">
              <span class="rp"><i class="dot darurat"></i>{activeDay.darurat} Darurat</span>
              <span class="rp"><i class="dot konsultasi"></i>{activeDay.konsultasi} Konsultasi</span>
              <span class="rp"><i class="dot mandiri"></i>{activeDay.mandiri} Mandiri</span>
            </div>
          </div>
        {/if}

        <div class="bar-chart" role="img" aria-label="Grafik tren skrining 14 hari terakhir">
          {#each trend14 as pt, idx (pt.tanggal)}
            <button
              type="button"
              class="bar-col"
              class:selected={hoveredDayIdx === idx}
              onmouseenter={() => (hoveredDayIdx = idx)}
              onfocus={() => (hoveredDayIdx = idx)}
              onclick={() => (hoveredDayIdx = idx)}
              title={`${pt.labelHari}: ${pt.total} sesi`}
            >
              <span class="bar-track">
                {#if pt.total > 0}
                  <span class="bar-stack" style={`height: ${Math.max(10, Math.round((pt.total / maxDailyTotal) * 100))}%`}>
                    {#if pt.darurat > 0}
                      <span class="seg darurat" style={`flex-grow: ${pt.darurat}`}></span>
                    {/if}
                    {#if pt.konsultasi > 0}
                      <span class="seg konsultasi" style={`flex-grow: ${pt.konsultasi}`}></span>
                    {/if}
                    {#if pt.mandiri > 0}
                      <span class="seg mandiri" style={`flex-grow: ${pt.mandiri}`}></span>
                    {/if}
                  </span>
                {:else}
                  <span class="bar-empty"></span>
                {/if}
              </span>
              <span class="bar-date">{pt.labelHari.split(' ')[0]}</span>
            </button>
          {/each}
        </div>

        <div class="dist-footer">
          <div class="stacked-bar">
            {#if hasTriageData}
              {#if overview.triage.T1.percentage > 0}
                <span class="seg darurat" style={`width: ${overview.triage.T1.percentage}%`}></span>
              {/if}
              {#if overview.triage.T2.percentage > 0}
                <span class="seg konsultasi" style={`width: ${overview.triage.T2.percentage}%`}></span>
              {/if}
              {#if overview.triage.T3.percentage > 0}
                <span class="seg mandiri" style={`width: ${overview.triage.T3.percentage}%`}></span>
              {/if}
            {/if}
          </div>
          <div class="dist-legend">
            <span><i class="dot darurat"></i>Gawat Darurat: <strong>{overview.triage.T1.percentage}%</strong> ({overview.triage.T1.count})</span>
            <span><i class="dot konsultasi"></i>Konsultasi Dokter: <strong>{overview.triage.T2.percentage}%</strong> ({overview.triage.T2.count})</span>
            <span><i class="dot mandiri"></i>Perawatan Mandiri: <strong>{overview.triage.T3.percentage}%</strong> ({overview.triage.T3.count})</span>
          </div>
        </div>
      </article>

      <article class="glass-card panel">
        <div class="panel-head">
          <div>
            <h3>Demografi &amp; Adopsi Pengguna Android</h3>
            <p class="panel-sub">Ringkasan profil anonim pasien untuk menyesuaikan bahasa edukasi dan alur aplikasi.</p>
          </div>
          <span class="meta-chip">{overview.penggunaDetail?.pasienBaru7Hari ?? 0} baru 7 hari</span>
        </div>

        <div class="mini-kpi-row">
          <div class="mini-tile">
            <span>Kepatuhan Privasi</span>
            <strong>{overview.penggunaDetail?.kepatuhanPrivasiPersen ?? 0}%</strong>
          </div>
          <div class="mini-tile">
            <span>Profil Lengkap</span>
            <strong>{overview.penggunaDetail?.profilLengkapPersen ?? 0}%</strong>
          </div>
          <div class="mini-tile">
            <span>Skrining Keluarga</span>
            <strong>{overview.skriningDetail?.rasioKeluargaPersen ?? 0}%</strong>
          </div>
          <div class="mini-tile">
            <span>Punya Alergi</span>
            <strong>{overview.penggunaDetail?.punyaCatatanAlergi ?? 0} akun</strong>
          </div>
        </div>

        <div class="sub-block">
          <h4>Kelompok Usia Pengguna</h4>
          <div class="h-bars">
            {#each overview.penggunaDetail?.demografiUsia ?? [] as age (age.kelompok)}
              <div class="h-bar-row">
                <div class="h-bar-label">
                  <span>{age.kelompok}</span>
                  <strong>{age.jumlah} ({age.persen}%)</strong>
                </div>
                <div class="h-bar-track">
                  <span class="h-bar-fill sky" style={`width: ${age.persen}%`}></span>
                </div>
              </div>
            {/each}
          </div>
        </div>

        <div class="sub-block">
          <h4>Distribusi Jenis Kelamin &amp; Versi Konten Aplikasi</h4>
          <div class="pill-stats">
            <span class="ps">Laki-laki: <strong>{overview.penggunaDetail?.demografiGender.lakiLaki ?? 0}</strong> ({pct(overview.penggunaDetail?.demografiGender.lakiLaki ?? 0, genderTotal)}%)</span>
            <span class="ps">Perempuan: <strong>{overview.penggunaDetail?.demografiGender.perempuan ?? 0}</strong> ({pct(overview.penggunaDetail?.demografiGender.perempuan ?? 0, genderTotal)}%)</span>
            {#if (overview.penggunaDetail?.demografiGender.belumDiisi ?? 0) > 0}
              <span class="ps">Belum diisi: <strong>{overview.penggunaDetail?.demografiGender.belumDiisi ?? 0}</strong></span>
            {/if}
          </div>
          {#if (overview.skriningDetail?.distribusiVersiAplikasi ?? []).length > 0}
            <div class="pill-stats" style="margin-top: 0.45rem;">
              {#each overview.skriningDetail?.distribusiVersiAplikasi ?? [] as av (av.versi)}
                <span class="ps" class:ok={av.terbaru}>
                  Versi {av.versi}{av.terbaru ? ' (terbaru)' : ''}: <strong>{av.jumlahSesi}</strong> sesi ({av.persen}%)
                </span>
              {/each}
            </div>
          {/if}
        </div>
      </article>
    </div>

    <!-- Grid 3 Kolom: Pola Klinis & Bahan Update Konten -->
    <div class="three-col-grid">
      <article class="glass-card panel">
        <div class="panel-head compact">
          <h3>Keluhan &amp; Lokasi Nyeri</h3>
          <p class="panel-sub">Area keluhan paling sering dipilih di Android.</p>
        </div>
        <div class="h-bars">
          {#if (overview.skriningDetail?.distribusiKeluhan ?? []).length === 0}
            <p class="empty-inline">Belum ada sesi skrining yang tercatat.</p>
          {:else}
            {#each overview.skriningDetail?.distribusiKeluhan ?? [] as item (item.label)}
              <div class="h-bar-row">
                <div class="h-bar-label">
                  <span>{item.label}</span>
                  <strong>{item.jumlah} ({item.persen}%)</strong>
                </div>
                <div class="h-bar-track">
                  <span class="h-bar-fill sky" style={`width: ${item.persen}%`}></span>
                </div>
              </div>
            {/each}
          {/if}
        </div>

        {#if (overview.skriningDetail?.lokasiNyeriTersering ?? []).length > 0}
          <div class="sub-block divider">
            <h4>Lokasi Nyeri Perut Tersering</h4>
            <div class="pill-stats">
              {#each overview.skriningDetail?.lokasiNyeriTersering ?? [] as loc (loc.label)}
                <span class="ps">{loc.label}: <strong>{loc.jumlah}</strong></span>
              {/each}
            </div>
          </div>
        {/if}
      </article>

      <article class="glass-card panel">
        <div class="panel-head compact">
          <h3>Dugaan Kondisi &amp; Pemicu</h3>
          <p class="panel-sub">Rata-rata tingkat keyakinan dan kebiasaan pemicu.</p>
        </div>
        <div class="h-bars">
          {#if (overview.skriningDetail?.distribusiDugaan ?? []).length === 0}
            <p class="empty-inline">Belum ada dugaan spesifik yang tercatat.</p>
          {:else}
            {#each overview.skriningDetail?.distribusiDugaan ?? [] as d (d.nama)}
              <div class="h-bar-row">
                <div class="h-bar-label">
                  <span>{d.nama}</span>
                  <strong>
                    {d.jumlah} ({d.persen}%){d.rataKeyakinanPersen !== null ? ` · ${d.rataKeyakinanPersen}% yakin` : ''}
                  </strong>
                </div>
                <div class="h-bar-track">
                  <span class="h-bar-fill indigo" style={`width: ${d.persen}%`}></span>
                </div>
              </div>
            {/each}
          {/if}
        </div>

        {#if (overview.skriningDetail?.pemicuTersering ?? []).length > 0}
          <div class="sub-block divider">
            <h4>Faktor Pemicu Tersering</h4>
            <div class="pill-stats">
              {#each overview.skriningDetail?.pemicuTersering ?? [] as pm (pm.label)}
                <span class="ps">{pm.label}: <strong>{pm.jumlah}</strong></span>
              {/each}
            </div>
          </div>
        {/if}
      </article>

      <article class="glass-card panel">
        <div class="panel-head compact">
          <h3>Gejala &amp; Tanda Bahaya</h3>
          <p class="panel-sub">Prioritas pembaruan edukasi keselamatan.</p>
        </div>

        {#if (overview.skriningDetail?.tandaBahayaTersering ?? []).length > 0}
          <div class="h-bars">
            {#each overview.skriningDetail?.tandaBahayaTersering ?? [] as rf (rf.label)}
              <div class="h-bar-row">
                <div class="h-bar-label">
                  <span>{rf.label}</span>
                  <strong>{rf.jumlah} ({rf.persenDariBahaya}%)</strong>
                </div>
                <div class="h-bar-track">
                  <span class="h-bar-fill danger" style={`width: ${rf.persenDariBahaya}%`}></span>
                </div>
              </div>
            {/each}
          </div>
        {:else}
          <p class="empty-inline">Belum ada tanda bahaya darurat yang dilaporkan.</p>
        {/if}

        <div class="sub-block divider">
          <h4>Gejala Pendukung Tersering</h4>
          {#if (overview.skriningDetail?.gejalaTersering ?? []).length === 0}
            <p class="empty-inline">Belum ada data jawaban gejala.</p>
          {:else}
            <div class="pill-stats">
              {#each overview.skriningDetail?.gejalaTersering ?? [] as g (g.label)}
                <span class="ps">{g.label}: <strong>{g.jumlah}</strong></span>
              {/each}
            </div>
          {/if}
        </div>
      </article>
    </div>

    <!-- Grid 2 Kolom: Papan Kontribusi Dokter & Kesehatan Sistem -->
    <div class="two-col-grid">
      <article class="glass-card panel">
        <div class="panel-head">
          <div>
            <h3>Kontribusi Tim Ahli Pakar</h3>
            <p class="panel-sub">Pantau keterlibatan dokter dalam menyusun dan memvalidasi silang konten.</p>
          </div>
          <button type="button" class="link-pill" onclick={() => onNavigate('pengguna')}>
            Kelola Tim
          </button>
        </div>

        {#if (overview.performaPakar ?? []).length === 0}
          <p class="empty-inline">Belum ada akun dokter yang terdaftar.</p>
        {:else}
          <div class="expert-list">
            {#each overview.performaPakar ?? [] as doc (doc.id)}
              <div class="expert-row">
                <div class="expert-meta">
                  <div class="expert-title">
                    <strong>{doc.nama}</strong>
                    {#if !doc.aktif}
                      <span class="tiny-pill off">Nonaktif</span>
                    {:else if doc.statusVerifikasi === 'VERIFIED'}
                      <span class="tiny-pill ok">Terverifikasi</span>
                    {:else if doc.statusVerifikasi === 'PENDING'}
                      <span class="tiny-pill warn">Menunggu STR</span>
                    {:else}
                      <span class="tiny-pill off">Ditolak</span>
                    {/if}
                  </div>
                  <span class="expert-sub">{doc.spesialisasi} · {doc.instansi}</span>
                  {#if doc.terakhirAktif}
                    <span class="expert-time">Terakhir aktif: {formatAuditWibTime(doc.terakhirAktif)}</span>
                  {/if}
                </div>
                <div class="expert-stats">
                  <div><strong>{doc.versiDisusun}</strong><span>Draf</span></div>
                  <div><strong>{doc.validasiSelesai}</strong><span>Validasi</span></div>
                  <div><strong>{doc.totalAktivitas}</strong><span>Aksi</span></div>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </article>

      <article class="glass-card panel">
        <div class="panel-head">
          <div>
            <h3>Kesehatan Platform &amp; Aktivitas Terbaru</h3>
            <p class="panel-sub">Status sesi aktif, proteksi masuk, dan jejak perubahan terbaru.</p>
          </div>
          <button type="button" class="link-pill" onclick={() => onNavigate('audit')}>
            Log Audit
          </button>
        </div>

        <div class="mini-kpi-row">
          <div class="mini-tile">
            <span>Sesi Android</span>
            <strong>{overview.kesehatanPlatform?.sesiAktifAndroid ?? 0}</strong>
          </div>
          <div class="mini-tile">
            <span>Sesi Web Staf</span>
            <strong>{overview.kesehatanPlatform?.sesiAktifWeb ?? 0}</strong>
          </div>
          <div class="mini-tile">
            <span>Terkunci</span>
            <strong class:bad-num={(overview.kesehatanPlatform?.akunTerkunciSaatIni ?? 0) > 0}>
              {overview.kesehatanPlatform?.akunTerkunciSaatIni ?? 0}
            </strong>
          </div>
          <div class="mini-tile">
            <span>Gagal Masuk (7 Hari)</span>
            <strong>{overview.kesehatanPlatform?.loginGagal7Hari ?? 0}</strong>
          </div>
        </div>

        <div class="activity-list">
          {#each (overview.aktivitasTerbaru ?? []).slice(0, 5) as act (act.id)}
            <div class="activity-row">
              <div class="activity-copy">
                <strong>{act.aksi}</strong>
                <span>{act.pelaku} · {act.entitas}</span>
              </div>
              <span class="activity-time">{formatAuditWibTime(act.waktu)}</span>
            </div>
          {:else}
            <p class="empty-inline">Belum ada aktivitas audit tercatat.</p>
          {/each}
        </div>
      </article>
    </div>
  {/if}
</section>

<style>
  .command-shell {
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
    padding: 1.35rem 1.45rem;
  }

  .hero-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1.25rem 1.75rem;
    flex-wrap: wrap;
  }

  .hero-copy {
    display: flex;
    flex-direction: column;
    gap: 0.42rem;
    max-width: 680px;
  }

  .hero-pills {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
  }

  .soft-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.2rem 0.65rem;
    border-radius: 999px;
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

  .soft-pill.neutral {
    background: var(--screna-surface-2);
    color: var(--screna-text-secondary);
  }

  .sync-stamp {
    font-size: 0.74rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
  }

  .hero-copy h2 {
    margin: 0;
    font-size: 1.42rem;
    font-weight: 800;
    letter-spacing: -0.025em;
    color: var(--screna-text);
  }

  .hero-sub {
    margin: 0;
    font-size: 0.86rem;
    color: var(--screna-text-secondary);
    line-height: 1.48;
  }

  .hero-actions {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    flex-wrap: wrap;
  }

  .btn-primary,
  .btn-glass,
  .gb-btn,
  .retry-pill,
  .link-pill {
    min-height: 40px;
    padding: 0.5rem 1.05rem;
    border-radius: 999px;
    font: 700 0.82rem/1 var(--screna-font);
    cursor: pointer;
    white-space: nowrap;
    transition: transform 0.12s ease, opacity 0.15s ease, background-color 0.15s ease;
  }

  .btn-primary {
    border: none;
    background: var(--screna-primary-gradient);
    color: #ffffff;
    box-shadow: 0 8px 18px rgba(14, 165, 233, 0.24);
  }

  .btn-glass {
    border: 1px solid var(--screna-glass-border);
    background: var(--screna-glass-strong);
    color: var(--screna-text);
  }

  .btn-glass.accent {
    background: var(--screna-accent-bg);
    border-color: var(--screna-accent-border);
    color: var(--nila-gelap);
  }

  .btn-primary:active,
  .btn-glass:active,
  .gb-btn:active,
  .link-pill:active {
    transform: scale(0.97);
  }

  .btn-glass:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .glass-alert,
  .glass-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.85rem 1.25rem;
    flex-wrap: wrap;
    border-radius: 20px;
    padding: 1rem 1.25rem;
    border: 1px solid var(--screna-glass-border);
  }

  .glass-alert.bad {
    background: var(--t1-latar);
    border-color: var(--t1-garis);
    color: var(--t1-teks);
    font-size: 0.86rem;
    font-weight: 600;
  }

  .retry-pill {
    min-height: 34px;
    border: 1px solid currentColor;
    background: var(--screna-surface);
    color: inherit;
  }

  .glass-banner.info {
    background: var(--screna-accent-soft);
    border-color: var(--screna-accent-border);
  }

  .glass-banner.warn {
    background: var(--t2-latar);
    border-color: var(--t2-garis);
  }

  .gb-copy {
    display: flex;
    flex-direction: column;
    gap: 0.16rem;
    max-width: 720px;
  }

  .gb-copy strong {
    font-size: 0.9rem;
    color: var(--screna-text);
  }

  .gb-copy span {
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
  }

  .gb-btn {
    border: none;
    background: var(--screna-primary-gradient);
    color: #ffffff;
  }

  .gb-btn.warn {
    background: var(--t2);
    color: #ffffff;
  }

  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 1.05rem;
  }

  .kpi-card {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 0.55rem;
    min-height: 146px;
  }

  .kpi-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.6rem;
  }

  .kpi-label {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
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
    color: var(--t3);
  }

  .kpi-icon.danger {
    background: var(--t1-latar);
    color: var(--t1);
  }

  .kpi-value {
    font-size: 1.92rem;
    font-weight: 800;
    letter-spacing: -0.03em;
    color: var(--screna-text);
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }

  .kpi-sub {
    margin: 0;
    font-size: 0.78rem;
    color: var(--screna-text-secondary);
    line-height: 1.4;
  }

  .panel {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .panel-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .panel-head.compact {
    flex-direction: column;
    gap: 0.14rem;
  }

  .panel-head h3 {
    margin: 0;
    font-size: 1.02rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--screna-text);
  }

  .panel-sub {
    margin: 0.15rem 0 0;
    font-size: 0.79rem;
    color: var(--screna-text-secondary);
  }

  .meta-chip {
    display: inline-flex;
    align-items: center;
    padding: 0.24rem 0.72rem;
    border-radius: 999px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    color: var(--screna-text-secondary);
    font-size: 0.74rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .link-pill {
    min-height: 34px;
    padding: 0.36rem 0.85rem;
    border: 1px solid var(--screna-accent-border);
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    font-size: 0.76rem;
  }

  .rec-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
    gap: 0.85rem;
  }

  .rec-card {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 18px;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .rec-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .prio-pill {
    padding: 0.16rem 0.58rem;
    border-radius: 999px;
    font-size: 0.7rem;
    font-weight: 800;
  }

  .prio-pill.tinggi {
    background: var(--t1-latar);
    color: var(--t1-teks);
  }

  .prio-pill.sedang {
    background: var(--t2-latar);
    color: var(--t2-teks);
  }

  .prio-pill.info {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .rec-cat {
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
  }

  .rec-card strong {
    font-size: 0.88rem;
    color: var(--screna-text);
    line-height: 1.32;
  }

  .rec-card p {
    margin: 0;
    font-size: 0.78rem;
    color: var(--screna-text-secondary);
    line-height: 1.44;
    flex: 1;
  }

  .rec-action {
    align-self: flex-start;
    margin-top: 0.25rem;
    border: 1px solid var(--screna-accent-border);
    background: var(--screna-surface);
    color: var(--screna-primary);
    border-radius: 999px;
    padding: 0.34rem 0.8rem;
    font: 700 0.75rem/1 var(--screna-font);
    cursor: pointer;
  }

  .two-col-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1.1rem;
  }

  .three-col-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.1rem;
  }

  .chart-readout {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    flex-wrap: wrap;
    padding: 0.65rem 0.88rem;
    border-radius: 14px;
    background: var(--screna-surface-2);
    font-size: 0.82rem;
  }

  .readout-pills {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
    font-size: 0.76rem;
    color: var(--screna-text-secondary);
  }

  .rp {
    display: inline-flex;
    align-items: center;
    gap: 0.32rem;
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    display: inline-block;
  }

  .dot.darurat,
  .seg.darurat {
    background: var(--t1);
  }

  .dot.konsultasi,
  .seg.konsultasi {
    background: var(--t2);
  }

  .dot.mandiri,
  .seg.mandiri {
    background: var(--t3);
  }

  .bar-chart {
    display: grid;
    grid-template-columns: repeat(14, minmax(0, 1fr));
    gap: 0.3rem;
    align-items: end;
    height: 150px;
    padding-top: 0.5rem;
  }

  .bar-col {
    border: none;
    background: transparent;
    padding: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.38rem;
    height: 100%;
    cursor: pointer;
  }

  .bar-track {
    width: 100%;
    max-width: 24px;
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    border-radius: 8px;
    background: var(--screna-surface-2);
    overflow: hidden;
  }

  .bar-col.selected .bar-track {
    outline: 2px solid var(--screna-primary);
    outline-offset: 1px;
  }

  .bar-stack {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 1px;
    border-radius: 8px;
    overflow: hidden;
  }

  .seg {
    display: block;
    width: 100%;
  }

  .bar-empty {
    display: block;
    width: 100%;
    height: 3px;
    background: var(--screna-border);
  }

  .bar-date {
    font-size: 0.68rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .dist-footer {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    padding-top: 0.7rem;
    border-top: 1px solid var(--garis-lembut);
  }

  .stacked-bar {
    display: flex;
    width: 100%;
    height: 10px;
    border-radius: 999px;
    background: var(--screna-surface-2);
    overflow: hidden;
    gap: 2px;
  }

  .stacked-bar .seg {
    height: 100%;
  }

  .dist-legend {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 0.9rem;
    flex-wrap: wrap;
    font-size: 0.75rem;
    color: var(--screna-text-secondary);
  }

  .dist-legend span {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }

  .dist-legend strong {
    color: var(--screna-text);
  }

  .mini-kpi-row {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.6rem;
  }

  .mini-tile {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 14px;
    padding: 0.7rem 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.16rem;
    font-variant-numeric: tabular-nums;
  }

  .mini-tile span {
    font-size: 0.7rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
  }

  .mini-tile strong {
    font-size: 1.08rem;
    font-weight: 800;
    color: var(--screna-text);
  }

  .mini-tile strong.bad-num {
    color: var(--t1-teks);
  }

  .sub-block {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .sub-block.divider {
    padding-top: 0.75rem;
    border-top: 1px solid var(--garis-lembut);
  }

  .sub-block h4 {
    margin: 0;
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--screna-text-secondary);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .h-bars {
    display: flex;
    flex-direction: column;
    gap: 0.62rem;
  }

  .h-bar-row {
    display: flex;
    flex-direction: column;
    gap: 0.28rem;
  }

  .h-bar-label {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.79rem;
    color: var(--screna-text);
  }

  .h-bar-label strong {
    font-size: 0.75rem;
    color: var(--screna-text-secondary);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .h-bar-track {
    width: 100%;
    height: 7px;
    border-radius: 999px;
    background: var(--screna-surface-2);
    overflow: hidden;
  }

  .h-bar-fill {
    display: block;
    height: 100%;
    border-radius: 999px;
    min-width: 0;
    transition: width 0.3s ease;
  }

  .h-bar-fill.sky {
    background: var(--screna-primary-gradient);
  }

  .h-bar-fill.indigo {
    background: linear-gradient(90deg, #38bdf8, #0284c7);
  }

  .h-bar-fill.danger {
    background: var(--t1);
  }

  .pill-stats {
    display: flex;
    flex-wrap: wrap;
    gap: 0.42rem;
  }

  .ps {
    display: inline-flex;
    align-items: center;
    gap: 0.28rem;
    padding: 0.26rem 0.64rem;
    border-radius: 999px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    font-size: 0.74rem;
    color: var(--screna-text-secondary);
  }

  .ps strong {
    color: var(--screna-text);
  }

  .ps.ok {
    background: var(--t3-latar);
    border-color: var(--t3-garis);
    color: var(--t3-teks);
  }

  .empty-inline {
    margin: 0;
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
    padding: 0.45rem 0;
  }

  .expert-list,
  .activity-list {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  .expert-row,
  .activity-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.85rem;
    padding: 0.78rem 0.92rem;
    border-radius: 16px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
  }

  .expert-meta,
  .activity-copy {
    display: flex;
    flex-direction: column;
    gap: 0.14rem;
    min-width: 0;
  }

  .expert-title {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
  }

  .expert-title strong,
  .activity-copy strong {
    font-size: 0.86rem;
    color: var(--screna-text);
  }

  .expert-sub,
  .expert-time,
  .activity-copy span,
  .activity-time {
    font-size: 0.74rem;
    color: var(--screna-text-secondary);
  }

  .activity-time {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .tiny-pill {
    padding: 0.14rem 0.5rem;
    border-radius: 999px;
    font-size: 0.68rem;
    font-weight: 700;
  }

  .tiny-pill.ok {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .tiny-pill.warn {
    background: var(--t2-latar);
    color: var(--t2-teks);
  }

  .tiny-pill.off {
    background: var(--t1-latar);
    color: var(--t1-teks);
  }

  .expert-stats {
    display: flex;
    gap: 0.75rem;
    flex-shrink: 0;
    font-variant-numeric: tabular-nums;
  }

  .expert-stats div {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 40px;
  }

  .expert-stats strong {
    font-size: 0.98rem;
    font-weight: 800;
    color: var(--screna-text);
    line-height: 1.1;
  }

  .expert-stats span {
    font-size: 0.67rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
  }

  .skeleton {
    pointer-events: none;
  }

  .sk {
    border-radius: 8px;
    background: var(--screna-surface-2);
  }

  .sk.short { width: 46%; height: 14px; }
  .sk.big { width: 38%; height: 34px; }
  .sk.med { width: 78%; height: 14px; }

  @media (max-width: 1180px) {
    .kpi-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .three-col-grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 960px) {
    .two-col-grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    .kpi-grid {
      grid-template-columns: 1fr;
    }
    .mini-kpi-row {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .bar-chart {
      gap: 0.16rem;
    }
    .expert-row,
    .activity-row {
      flex-direction: column;
      align-items: flex-start;
    }
  }
</style>
