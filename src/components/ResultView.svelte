<script lang="ts">
  import type { ScreeningResult } from '../../shared/types';
  import type { SessionAnswer } from '../../shared/api';
  import { factLabel } from '../lib/kb.svelte';
  import { durationLabel } from '../lib/format';
  import TriageScale from './TriageScale.svelte';

  let {
    result,
    answers = null,
    contextHidden = false,
    traceHidden = false,
    audience = 'pasien',
  }: {
    result: ScreeningResult;
    answers?: SessionAnswer[] | null;
    contextHidden?: boolean;
    traceHidden?: boolean;
    audience?: 'pasien' | 'dokter';
  } = $props();

  const isEmergency = $derived(result.triageCode === 'T1');
  const typeLabel: Record<string, string> = {
    RED_FLAG: 'Red flag',
    DIAGNOSIS: 'Dugaan',
    TRIAGE: 'Triase',
    DEFAULT: 'Default',
  };
  const typeClass: Record<string, string> = {
    RED_FLAG: 'red',
    DIAGNOSIS: '',
    TRIAGE: 'amber',
    DEFAULT: 'gray',
  };

  /** Warna teks (putih atau tinta) dengan kontras tertinggi di atas warna triase dari basis pengetahuan. */
  function onColor(hex: string): string {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex);
    if (!m) return '#fff';
    const n = parseInt(m[1], 16);
    const lin = (c: number) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
    const contrastWhite = 1.05 / (L + 0.05);
    const contrastInk = (L + 0.05) / 0.0671; // tinta #1a2238: L ≈ 0,0171
    return contrastWhite >= contrastInk ? '#fff' : '#1a2238';
  }
</script>

<div class="result" aria-live="polite">
  <!-- Putusan triase: satu-satunya bagian yang berwarna kuat -->
  <section
    class="verdict"
    style:--tc={result.triage.colorHex}
    style:--tb={result.triage.bgHex}
    style:--ton={onColor(result.triage.colorHex)}
    aria-labelledby="putusan"
  >
    <div class="v-head">
      <span class="v-code" aria-hidden="true">{result.triageCode}</span>
      <div>
        <p class="v-kicker">Tingkat urgensi {result.triageCode}</p>
        <h2 id="putusan" class="v-name">{result.triage.name}</h2>
      </div>
    </div>
    <p class="v-time"><strong>Kapan bertindak:</strong> {result.triage.timeframe}</p>
    <p class="v-rec">{result.triage.recommendation}</p>

    {#if isEmergency && audience === 'pasien'}
      <div class="row v-actions">
        <a class="btn danger big" href="tel:119">Hubungi 119</a>
        <a class="btn secondary big" href="https://www.google.com/maps/search/IGD+terdekat" target="_blank" rel="noopener noreferrer"
          >Cari IGD terdekat<span class="visually-hidden"> (membuka Google Maps di tab baru)</span></a
        >
      </div>
    {/if}

    <div class="v-scale">
      <TriageScale active={result.triageCode} compact youLabel={audience === 'dokter' ? 'Hasil pasien' : 'Hasil Anda'} />
    </div>
    <p class="v-note">{result.notADiagnosisLabel}. Hasil ini adalah skrining awal.</p>
  </section>

  {#if result.hasRedFlag}
    <section class="alert danger" aria-label="Tanda bahaya">
      <strong>Tanda bahaya terdeteksi.</strong>
      {#if result.triggeredRedFlagSymptoms.length}
        <ul class="clean">
          {#each result.triggeredRedFlagSymptoms as s (s.code)}
            <li>{s.label}</li>
          {/each}
        </ul>
      {/if}
      {#each result.redFlagReasons as r (r.ruleCode)}
        <p class="small" style="margin:.4rem 0 0">{r.explanation}</p>
      {/each}
    </section>
  {/if}

  {#if result.triage.dontList.length}
    <section class="panel">
      <h3>Hindari dulu</h3>
      <ul class="clean dont">
        {#each result.triage.dontList as item (item)}
          <li>{item}</li>
        {/each}
      </ul>
    </section>
  {/if}

  <!-- Dugaan kondisi -->
  <section class="panel" aria-labelledby="dugaan">
    <h3 id="dugaan">Kemungkinan kondisi yang sesuai</h3>
    {#if result.suspectedDiseases.length === 0}
      <p class="muted" style="margin:0">
        {#if result.hasRedFlag}
          Penilaian kondisi dihentikan karena tanda bahaya diprioritaskan. Utamakan pertolongan medis segera.
        {:else}
          Kombinasi gejala tidak mengarah ke salah satu dari 5 kondisi yang dikenali Healio (GERD, gastritis, diare akut,
          konstipasi, apendisitis). Pantau gejala dan konsultasikan ke dokter bila menetap atau memburuk.
        {/if}
      </p>
    {:else}
      <div class="diseases">
        {#each result.suspectedDiseases as d, i (d.code)}
          <article class={['disease', { main: i === 0 }]}>
            {#if i === 0}<p class="d-rank">Paling sesuai</p>{/if}
            <div class="d-head">
              <h4>{d.name}</h4>
              <span class="d-pct"><strong>{d.matchPercentage}%</strong> gejala khas cocok</span>
            </div>
            <div class="progress" aria-hidden="true"><span style:width="{d.matchPercentage}%"></span></div>
            <p class="d-desc">{d.shortDescription}</p>
            {#if d.matchedSymptoms.length}
              <div class="row chips">
                {#each d.matchedSymptoms as s (s.code)}
                  <span class="chip">{s.label}</span>
                {/each}
              </div>
            {/if}
            {#if d.education}
              <div class="edu">
                <details class="acc" open={i === 0}>
                  <summary><span class="dot ok" aria-hidden="true"></span>Yang dapat dilakukan</summary>
                  <div class="acc-body">
                    <ul class="clean">{#each d.education.doList as x (x)}<li>{x}</li>{/each}</ul>
                  </div>
                </details>
                <details class="acc">
                  <summary><span class="dot warn" aria-hidden="true"></span>Yang perlu dihindari</summary>
                  <div class="acc-body">
                    <ul class="clean">{#each d.education.avoidList as x (x)}<li>{x}</li>{/each}</ul>
                  </div>
                </details>
                <details class="acc">
                  <summary><span class="dot bad" aria-hidden="true"></span>Segera ke dokter bila</summary>
                  <div class="acc-body">
                    <ul class="clean">{#each d.education.seeDoctorList as x (x)}<li>{x}</li>{/each}</ul>
                  </div>
                </details>
              </div>
            {/if}
          </article>
        {/each}
      </div>
    {/if}
  </section>

  <!-- Konteks -->
  <section class="panel" aria-labelledby="konteks">
    <h3 id="konteks">Yang ikut dipertimbangkan</h3>
    {#if contextHidden}
      <p class="muted small" style="margin:0">Pasien tidak membagikan data konteks (durasi, kelompok rentan, tanda waspada).</p>
    {:else}
      <dl class="ctx">
        <div><dt>Lama keluhan</dt><dd>{durationLabel(result.contextSummary.durationDays)}</dd></div>
        <div><dt>Kelompok rentan</dt><dd>{result.contextSummary.isVulnerable ? 'Ya' : 'Tidak'}</dd></div>
        <div><dt>Tanda waspada</dt><dd>{result.contextSummary.hasAlarmSigns ? 'Ya' : 'Tidak'}</dd></div>
      </dl>
    {/if}
  </section>

  <!-- Penjelasan (explainability) -->
  {#if !traceHidden}
    <details class="panel why" open={audience === 'dokter'}>
      <summary>
        <span>
          <strong>Mengapa hasilnya seperti ini?</strong>
          <span class="small muted">{result.firedRules.length} aturan terpenuhi, diurutkan sesuai penalaran</span>
        </span>
      </summary>
      <p class="small muted why-intro">
        Healio memakai sistem pakar berbasis aturan (forward chaining): setiap aturan yang syaratnya terpenuhi oleh jawaban
        Anda menghasilkan kesimpulan baru, sampai tingkat urgensi ditentukan.
      </p>
      {#if result.firedRules.length === 0}
        <p class="muted small" style="margin:0">Jejak aturan tidak dibagikan atau tidak tersedia.</p>
      {:else}
        <ol class="trace">
          {#each result.firedRules as f (f.step)}
            <li>
              <div class="row" style="gap:.4rem">
                <span class="badge gray">{f.code}</span>
                <span class="badge {typeClass[f.type]}">{typeLabel[f.type] ?? f.type}</span>
                <code>{f.expression}</code>
                <span class="small muted">→ {f.conclusionLabel}</span>
              </div>
              <p class="small" style="margin:.35rem 0 0">{f.explanation}</p>
              {#if f.matchedFacts.length}
                <div class="row" style="gap:.3rem;margin-top:.35rem">
                  {#each f.matchedFacts as fact (fact)}
                    <span class="chip" title={fact}>{factLabel(fact)}</span>
                  {/each}
                </div>
              {/if}
            </li>
          {/each}
        </ol>
      {/if}
    </details>
  {/if}

  {#if answers}
    <section class="panel" aria-labelledby="jawaban">
      <h3 id="jawaban">Jawaban skrining</h3>
      <div class="table-wrap">
        <table>
          <tbody>
            {#each answers as a (a.code)}
              <tr>
                <td style="width:56px"><span class="badge gray">{a.code}</span></td>
                <td>{a.label}{#if a.isRedFlag}&nbsp;<span class="badge red">tanda bahaya</span>{/if}</td>
                <td style="width:70px"><strong class={{ yes: a.answer }}>{a.answer ? 'Ya' : 'Tidak'}</strong></td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>
  {/if}

  <p class="small muted center kb">Dinilai dengan basis pengetahuan versi {result.kbVersion}.</p>
</div>

<style>
  .result {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .verdict {
    background: var(--tb);
    border: 2px solid var(--tc);
    border-radius: var(--r-panel);
    padding: 1.5rem;
    animation: reveal 0.45s ease-out both;
  }
  @keyframes reveal {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }
  .v-head {
    display: flex;
    align-items: center;
    gap: 1rem;
    margin-bottom: 1rem;
  }
  .v-code {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    width: 4.2rem;
    height: 4.2rem;
    border-radius: 14px;
    background: var(--tc);
    color: var(--ton);
    font: 800 1.7rem/1 var(--font-head);
    letter-spacing: -0.02em;
  }
  .v-kicker {
    margin: 0 0 0.1rem;
    font-size: 0.92rem;
    font-weight: 700;
    color: #3d4458;
  }
  .v-name {
    margin: 0;
    font-size: clamp(1.6rem, 1.2rem + 1.6vw, 2.15rem);
    line-height: 1.1;
    letter-spacing: -0.025em;
  }
  .v-time {
    margin-bottom: 0.35rem;
    font-size: 1.08rem;
  }
  .v-rec {
    margin: 0;
    font-size: 1.05rem;
    max-width: 60ch;
  }
  .v-actions {
    margin-top: 1.25rem;
  }
  .v-scale {
    margin-top: 1.4rem;
    padding-top: 1.1rem;
    border-top: 1px solid color-mix(in srgb, var(--tc) 35%, transparent);
  }
  .v-note {
    margin: 0.9rem 0 0;
    font-size: 0.88rem;
    color: #3d4458;
  }

  .panel {
    background: var(--putih);
    border: 1px solid var(--garis-lembut);
    border-radius: var(--r-panel);
    padding: 1.35rem 1.5rem;
  }
  .panel > h3 {
    margin-bottom: 0.8rem;
  }
  .dont li::marker {
    content: '✕  ';
    color: var(--t1);
    font-weight: 700;
  }

  .diseases {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .disease {
    padding: 1rem 1.1rem;
    border: 1px solid var(--garis);
    border-radius: var(--r-ctrl);
  }
  .disease.main {
    border: 1.5px solid var(--nila-garis);
    background: #fbfcff;
  }
  .d-rank {
    margin: 0 0 0.25rem;
    font-size: 0.85rem;
    font-weight: 700;
    color: var(--nila);
  }
  .d-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.4rem 1rem;
    flex-wrap: wrap;
  }
  .d-head h4 {
    margin: 0;
    font-size: 1.15rem;
  }
  .disease:not(.main) .d-head h4 {
    font-size: 1.05rem;
  }
  .d-pct {
    font-size: 0.9rem;
    color: var(--abu);
    font-variant-numeric: tabular-nums;
  }
  .d-pct strong {
    color: var(--nila-tua);
  }
  .disease .progress {
    margin-top: 0.5rem;
    height: 6px;
  }
  .disease:not(.main) .progress > span {
    background: #8c96c4;
  }
  .d-desc {
    margin: 0.55rem 0;
    color: #343c50;
  }
  .chips {
    gap: 0.35rem;
  }
  .edu {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    margin-top: 0.9rem;
  }
  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    flex-shrink: 0;
  }
  .dot.ok {
    background: var(--t3);
  }
  .dot.warn {
    background: var(--t2);
  }
  .dot.bad {
    background: var(--t1);
  }

  .ctx {
    margin: 0;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.75rem;
  }
  .ctx div {
    padding: 0.7rem 0.9rem;
    background: var(--kertas);
    border-radius: var(--r-ctrl);
  }
  .ctx dt {
    font-size: 0.85rem;
    color: var(--abu);
  }
  .ctx dd {
    margin: 0;
    font-weight: 700;
  }

  details.why > summary {
    list-style: none;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 1rem;
    margin: -0.35rem -0.5rem;
    padding: 0.35rem 0.5rem;
    border-radius: var(--r-ctrl);
  }
  details.why > summary::-webkit-details-marker {
    display: none;
  }
  details.why > summary > span {
    display: flex;
    flex-direction: column;
  }
  details.why > summary > span strong {
    font-size: 1.15rem;
  }
  details.why > summary::after {
    content: '';
    margin-left: auto;
    width: 0.55rem;
    height: 0.55rem;
    border-right: 2px solid var(--nila);
    border-bottom: 2px solid var(--nila);
    transform: rotate(45deg) translate(-2px, -2px);
    transition: transform 0.2s;
    flex-shrink: 0;
  }
  details.why[open] > summary::after {
    transform: rotate(-135deg) translate(-2px, -2px);
  }
  .why-intro {
    margin: 1rem 0 0.9rem;
  }
  ol.trace {
    margin: 0;
    padding-left: 1.3rem;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }
  ol.trace li::marker {
    color: var(--abu);
    font-weight: 700;
  }
  .yes {
    color: var(--nila-tua);
  }
  .kb {
    margin: 0;
  }

  @media (max-width: 600px) {
    .verdict {
      padding: 1.15rem;
    }
    .v-code {
      width: 3.4rem;
      height: 3.4rem;
      font-size: 1.4rem;
    }
    .panel {
      padding: 1.1rem;
    }
    .ctx {
      grid-template-columns: 1fr;
    }
  }
</style>
