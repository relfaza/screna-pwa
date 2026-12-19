<script lang="ts">
  import TriageScale from '../components/TriageScale.svelte';
  import { session } from '../lib/session.svelte';

  /** Tautan unduhan APK diatur saat build (VITE_ANDROID_APK_URL). */
  const apkUrl: string | undefined = import.meta.env.VITE_ANDROID_APK_URL || undefined;

  const flow = [
    {
      title: 'Pakar menyusun draf',
      text: 'Dokter terverifikasi mengubah gejala, aturan, ambang durasi, dan edukasi di draf. Versi yang dipakai pasien tidak tersentuh.',
    },
    {
      title: 'Uji regresi otomatis',
      text: '13 kasus uji dan 36 vinyet klinis. Draf ditolak bila ada satu saja tanda bahaya yang terlewat.',
    },
    {
      title: 'Pakar lain memvalidasi',
      text: 'Validasi wajib oleh pakar yang tidak ikut mengubah draf, agar setiap perubahan dilihat dua orang.',
    },
    {
      title: 'Admin menerbitkan',
      text: 'Versi baru terbit dengan nomor versi. Aplikasi Android mengunduhnya otomatis, dan semua langkah tercatat di log audit.',
    },
  ];

  const conditions = [
    { name: 'GERD', note: 'Asam lambung naik, panas di dada' },
    { name: 'Gastritis (maag)', note: 'Perih ulu hati, mual, begah' },
    { name: 'Diare akut', note: 'BAB cair 3 kali atau lebih sehari' },
    { name: 'Konstipasi', note: 'BAB jarang, feses keras' },
    { name: 'Apendisitis akut', note: 'Nyeri berpindah ke perut kanan bawah' },
  ];
</script>

<div class="container home">
  <section class="hero" aria-labelledby="judul">
    <div class="intro">
      <h1 id="judul">Keluhan perut? Ketahui seberapa mendesak.</h1>
      <p class="lead">
        Healio adalah aplikasi Android untuk skrining awal keluhan pencernaan. Pasien menjawab pertanyaan ya/tidak
        selama <span class="nowrap">1–3 menit</span>, lalu tahu apakah perlu ke IGD, ke dokter, atau cukup merawat diri di
        rumah, lengkap dengan alasannya.
      </p>
    </div>

    <div class="doors">
      <section class="door app" aria-labelledby="unduh">
        <div class="door-head">
          <span class="phone" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
              <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
              <path d="M10.5 18.5h3" />
            </svg>
          </span>
          <div>
            <h2 id="unduh">Untuk pasien</h2>
            <p class="small muted">Skrining, riwayat, dan berbagi hasil ke dokter ada di aplikasi.</p>
          </div>
        </div>
        {#if apkUrl}
          <div><a class="btn big" href={apkUrl} download>Unduh aplikasi Android</a></div>
        {:else}
          <p class="small">Aplikasi Android dibagikan langsung oleh tim Healio selama masa uji coba.</p>
        {/if}
        <p class="sos">
          Muntah darah, BAB hitam, sangat lemas, atau nyeri perut hebat? <a href="tel:119">Hubungi 119</a> atau segera ke
          IGD.
        </p>
      </section>

      <section class="door" aria-labelledby="staf">
        <h2 id="staf">Untuk dokter dan admin</h2>
        <p class="small muted">
          Konsol web untuk menyusun dan memvalidasi basis pengetahuan, menerima ringkasan dari pasien, dan mengelola akun.
        </p>
        {#if session.user}
          <div><a class="btn" href={session.user.peran === 'admin' ? '#/admin' : '#/kb'}>Buka konsol</a></div>
        {:else}
          <div class="row">
            <a class="btn" href="#/masuk">Masuk staf</a>
            <a class="btn secondary" href="#/daftar">Daftar sebagai pakar</a>
          </div>
        {/if}
      </section>
    </div>
  </section>

  <section class="block" aria-labelledby="hasil">
    <div class="block-head">
      <h2 id="hasil">Hasil yang diterima pasien</h2>
      <p class="muted">Satu dari tiga tingkat urgensi (triase), ditambah kemungkinan kondisi dan cara merawatnya.</p>
    </div>
    <TriageScale />
  </section>

  <section class="block" aria-labelledby="cara">
    <div class="block-head">
      <h2 id="cara">Bagaimana isi klinisnya dijaga</h2>
      <p class="muted">Setiap perubahan pertanyaan, aturan, dan edukasi melewati empat langkah ini sebelum sampai ke pasien.</p>
    </div>
    <ol class="steps">
      {#each flow as s, i (s.title)}
        <li>
          <span class="num" aria-hidden="true">{i + 1}</span>
          <div>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
          </div>
        </li>
      {/each}
    </ol>
  </section>

  <section class="block" aria-labelledby="cakupan">
    <div class="block-head">
      <h2 id="cakupan">Kondisi yang bisa dikenali</h2>
      <p class="muted">
        Lima kondisi pencernaan yang sering terjadi. Bila gejala tidak cocok dengan kelimanya, pasien diarahkan untuk
        berkonsultasi.
      </p>
    </div>
    <dl class="conds">
      {#each conditions as c (c.name)}
        <div>
          <dt>{c.name}</dt>
          <dd>{c.note}</dd>
        </div>
      {/each}
    </dl>
  </section>
</div>

<style>
  .home {
    display: flex;
    flex-direction: column;
    gap: 4rem;
    padding-top: 3rem;
  }

  /* Hero: judul di kiri, pintu masuk skrining langsung di kanan */
  .hero {
    display: grid;
    grid-template-columns: 1.1fr 1fr;
    gap: 2.5rem;
    align-items: start;
  }
  .hero h1 {
    font-size: clamp(2rem, 1.3rem + 2.6vw, 3.05rem);
    line-height: 1.08;
    letter-spacing: -0.028em;
    max-width: 13ch;
    margin-bottom: 1.25rem;
  }
  .nowrap {
    white-space: nowrap;
  }
  .lead {
    font-size: 1.15rem;
    line-height: 1.6;
    max-width: 46ch;
  }

  /* Dua pintu: pasien ke aplikasi Android, staf ke konsol web */
  .doors {
    display: grid;
    gap: 0.9rem;
  }
  .door {
    background: var(--putih);
    border: 1px solid var(--garis);
    border-radius: var(--r-panel);
    padding: 1.35rem;
    display: grid;
    gap: 0.75rem;
  }
  .door.app {
    border: 1.5px solid var(--nila-garis);
  }
  .door h2 {
    font-size: 1.2rem;
    margin: 0;
  }
  .door p {
    margin: 0;
  }
  .door .row {
    gap: 0.6rem;
  }
  .phone {
    display: grid;
    place-items: center;
    width: 46px;
    height: 46px;
    border-radius: 11px;
    background: var(--nila-muda);
    color: var(--nila-tua);
    flex: none;
  }
  .door-head {
    display: flex;
    gap: 0.9rem;
    align-items: center;
  }
  .sos {
    margin: 0;
    font-size: 0.93rem;
    color: #5c1515;
  }
  .sos a {
    color: var(--t1-teks);
    font-weight: 700;
  }

  .block {
    display: grid;
    grid-template-columns: 1fr 1.45fr;
    gap: 2.5rem;
    align-items: start;
    padding-top: 2.5rem;
    border-top: 1px solid var(--garis);
  }
  .block-head p {
    margin: 0;
  }

  .steps {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 1.4rem;
  }
  .steps li {
    display: grid;
    grid-template-columns: 2.4rem 1fr;
    gap: 0.9rem;
    position: relative;
  }
  .steps li:not(:last-child)::before {
    /* garis penghubung antar langkah: ini memang urutan */
    content: '';
    position: absolute;
    left: calc(1.2rem - 1px);
    top: 2.6rem;
    bottom: -1.2rem;
    width: 2px;
    background: var(--nila-garis);
  }
  .num {
    display: grid;
    place-items: center;
    width: 2.4rem;
    height: 2.4rem;
    border-radius: 50%;
    background: var(--nila);
    color: #fff;
    font-weight: 800;
  }
  .steps h3 {
    margin: 0.3rem 0 0.2rem;
    font-size: 1.1rem;
  }
  .steps p {
    margin: 0;
    color: var(--abu);
  }

  .conds {
    margin: 0;
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 1.1rem 1.5rem;
  }
  .conds dt {
    font-weight: 700;
  }
  .conds dd {
    margin: 0;
    color: var(--abu);
    font-size: 0.95rem;
  }

  @media (max-width: 820px) {
    .home {
      gap: 2.75rem;
      padding-top: 1.75rem;
    }
    .hero,
    .block {
      grid-template-columns: 1fr;
      gap: 1.25rem;
    }
    .block {
      padding-top: 2rem;
    }
  }
  @media (max-width: 480px) {
    .conds {
      grid-template-columns: 1fr;
    }
  }
</style>
