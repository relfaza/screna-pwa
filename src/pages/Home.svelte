<script lang="ts">
  import { session } from '../lib/session.svelte';
  import { go } from '../lib/router.svelte';

  const conditions = [
    { name: 'GERD (asam lambung naik)', note: 'Panas di dada, asam naik ke mulut' },
    { name: 'Gastritis (maag)', note: 'Perih ulu hati, mual, begah' },
    { name: 'Diare akut', note: 'BAB cair ≥ 3 kali sehari' },
    { name: 'Konstipasi', note: 'BAB jarang, feses keras' },
    { name: 'Apendisitis akut', note: 'Nyeri pindah ke perut kanan bawah' },
  ];
</script>

<div class="container stack">
  <section class="hero card">
    <div class="stack">
      <span class="badge">Skrining awal gangguan pencernaan</span>
      <h1>Kenali tanda bahaya lebih awal, ketahui langkah yang tepat.</h1>
      <p class="muted">
        Jawab beberapa pertanyaan ya/tidak. Healio menilai tanda bahaya terlebih dahulu, lalu memberi tingkat urgensi
        (triase), kemungkinan kondisi, edukasi perawatan, dan penjelasan alasan di balik hasilnya.
      </p>
      <div class="row">
        <button class="btn big" onclick={() => go('/skrining')}>Mulai skrining</button>
        {#if !session.user}
          <button class="btn big secondary" onclick={() => go('/masuk')}>Masuk</button>
        {/if}
      </div>
    </div>
  </section>

  <div class="grid">
    <div class="card flat triage-card" style="--c:#C62828">
      <strong>T1 · Gawat Darurat</strong>
      <p class="small muted">Segera ke IGD atau hubungi 119.</p>
    </div>
    <div class="card flat triage-card" style="--c:#E08E0B">
      <strong>T2 · Perlu Konsultasi Dokter</strong>
      <p class="small muted">Periksa ke dokter dalam 24–72 jam.</p>
    </div>
    <div class="card flat triage-card" style="--c:#2E7D32">
      <strong>T3 · Perawatan Mandiri</strong>
      <p class="small muted">Edukasi dan pemantauan 24–48 jam.</p>
    </div>
  </div>

  <section class="card flat">
    <h2>Cakupan skrining</h2>
    <div class="grid">
      {#each conditions as c}
        <div>
          <strong>{c.name}</strong>
          <p class="small muted" style="margin:0">{c.note}</p>
        </div>
      {/each}
    </div>
  </section>

  <section class="alert warn">
    <strong>Penting:</strong> Healio adalah alat bantu skrining awal dan edukasi, bukan pengganti pemeriksaan oleh tenaga
    medis. Hasil skrining bukan diagnosis. Dalam keadaan darurat segera hubungi <a href="tel:119">119</a>.
  </section>
</div>

<style>
  .hero {
    background: linear-gradient(135deg, #ffffff 0%, var(--primary-50) 100%);
    padding: 2rem 1.5rem;
  }
  .hero h1 {
    font-size: 2rem;
    max-width: 30ch;
  }
  .triage-card {
    border-left: 6px solid var(--c);
  }
  .triage-card strong {
    color: var(--c);
  }
  .triage-card p {
    margin: 0.3rem 0 0;
  }
  @media (max-width: 600px) {
    .hero h1 {
      font-size: 1.5rem;
    }
  }
</style>
