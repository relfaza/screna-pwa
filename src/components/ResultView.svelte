<script lang="ts">
  import type { ScreeningResult } from '../../shared/types';
  import type { SessionAnswer } from '../../shared/api';
  import { factLabel } from '../lib/kb.svelte';
  import { durationLabel } from '../lib/format';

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
</script>

<div class="stack" aria-live="polite">
  <!-- Tingkat triase -->
  <section
    class="triage card flat"
    style="--tc:{result.triage.colorHex};--tb:{result.triage.bgHex}"
    aria-label="Tingkat triase"
  >
    <div class="row between">
      <span class="tcode">{result.triageCode}</span>
      <span class="badge gray">{result.notADiagnosisLabel}</span>
    </div>
    <h2 class="tname">{result.triage.name}</h2>
    <p class="tframe"><strong>Waktu tindakan:</strong> {result.triage.timeframe}</p>
    <p class="trec">{result.triage.recommendation}</p>

    {#if isEmergency && audience === 'pasien'}
      <div class="row emergency-actions">
        <a class="btn danger big" href="tel:119">📞 Hubungi 119</a>
        <a
          class="btn secondary big"
          href="https://www.google.com/maps/search/IGD+terdekat"
          target="_blank"
          rel="noopener noreferrer">🏥 Cari IGD terdekat</a
        >
      </div>
    {/if}
  </section>

  {#if result.hasRedFlag}
    <section class="alert danger">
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
    <section class="card flat">
      <h3>Yang tidak boleh dilakukan</h3>
      <ul class="clean">
        {#each result.triage.dontList as item}
          <li>{item}</li>
        {/each}
      </ul>
    </section>
  {/if}

  <!-- Dugaan kondisi -->
  <section class="card flat">
    <h3>Kemungkinan kondisi yang sesuai</h3>
    {#if result.suspectedDiseases.length === 0}
      <p class="muted" style="margin:0">
        {#if result.hasRedFlag}
          Penilaian kondisi dihentikan karena tanda bahaya diprioritaskan. Utamakan pertolongan medis segera.
        {:else}
          Kombinasi gejala tidak mengarah spesifik pada 5 kondisi dalam cakupan skrining Healio (GERD, gastritis, diare
          akut, konstipasi, apendisitis). Pantau gejala dan konsultasikan ke dokter bila menetap atau memburuk.
        {/if}
      </p>
    {:else}
      <div class="stack tight">
        {#each result.suspectedDiseases as d, i (d.code)}
          <div class="disease">
            <div class="row between">
              <strong>{i === 0 ? 'Dugaan utama: ' : ''}{d.name}</strong>
              <span class="badge">{d.matchPercentage}% gejala khas cocok</span>
            </div>
            <div class="progress" aria-hidden="true"><span style="width:{d.matchPercentage}%"></span></div>
            <p class="small muted" style="margin:.35rem 0">{d.shortDescription}</p>
            {#if d.matchedSymptoms.length}
              <div class="row" style="gap:.35rem">
                {#each d.matchedSymptoms as s (s.code)}
                  <span class="chip">{s.label}</span>
                {/each}
              </div>
            {/if}
            {#if d.education}
              <div class="stack tight mt">
                <details class="acc" open={i === 0}>
                  <summary>✅ Yang dapat dilakukan</summary>
                  <div class="acc-body">
                    <ul class="clean">{#each d.education.doList as x}<li>{x}</li>{/each}</ul>
                  </div>
                </details>
                <details class="acc">
                  <summary>🚫 Yang perlu dihindari</summary>
                  <div class="acc-body">
                    <ul class="clean">{#each d.education.avoidList as x}<li>{x}</li>{/each}</ul>
                  </div>
                </details>
                <details class="acc">
                  <summary>🩺 Segera ke dokter bila</summary>
                  <div class="acc-body">
                    <ul class="clean">{#each d.education.seeDoctorList as x}<li>{x}</li>{/each}</ul>
                  </div>
                </details>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </section>

  <!-- Konteks -->
  <section class="card flat">
    <h3>Konteks yang dipertimbangkan</h3>
    {#if contextHidden}
      <p class="muted small" style="margin:0">Pasien tidak membagikan data konteks (durasi, kelompok rentan, tanda waspada).</p>
    {:else}
      <div class="row" style="gap:.4rem">
        <span class="chip">Durasi: {durationLabel(result.contextSummary.durationDays)}</span>
        <span class="chip">Kelompok rentan: {result.contextSummary.isVulnerable ? 'Ya' : 'Tidak'}</span>
        <span class="chip">Tanda waspada: {result.contextSummary.hasAlarmSigns ? 'Ya' : 'Tidak'}</span>
      </div>
    {/if}
  </section>

  <!-- Penjelasan (explainability) -->
  {#if !traceHidden}
    <section class="card flat">
      <h3>Mengapa hasilnya seperti ini?</h3>
      <p class="small muted">
        Healio memakai sistem pakar berbasis aturan (forward chaining). Berikut aturan yang terpenuhi secara berurutan.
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
              <p class="small" style="margin:.3rem 0 0">{f.explanation}</p>
              {#if f.matchedFacts.length}
                <div class="row" style="gap:.3rem;margin-top:.3rem">
                  {#each f.matchedFacts as fact}
                    <span class="chip" title={fact}>{factLabel(fact)}</span>
                  {/each}
                </div>
              {/if}
            </li>
          {/each}
        </ol>
      {/if}
    </section>
  {/if}

  {#if answers}
    <section class="card flat">
      <h3>Jawaban skrining</h3>
      <div class="table-wrap">
        <table>
          <tbody>
            {#each answers as a (a.code)}
              <tr>
                <td style="width:56px"><span class="badge gray">{a.code}</span></td>
                <td>{a.label}{#if a.isRedFlag}&nbsp;<span class="badge red">red flag</span>{/if}</td>
                <td style="width:70px"><strong class:yes={a.answer}>{a.answer ? 'Ya' : 'Tidak'}</strong></td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>
  {/if}

  <p class="small muted center" style="margin:0">
    Basis pengetahuan v{result.kbVersion} · Hasil ini adalah skrining awal, bukan diagnosis medis.
  </p>
</div>

<style>
  .triage {
    border: 2px solid var(--tc);
    background: var(--tb);
  }
  .tcode {
    font: 700 0.85rem var(--font-head);
    color: #fff;
    background: var(--tc);
    border-radius: 999px;
    padding: 0.2rem 0.7rem;
  }
  .tname {
    color: var(--tc);
    margin-top: 0.6rem;
    font-size: 1.45rem;
  }
  .tframe {
    margin-bottom: 0.35rem;
  }
  .trec {
    margin-bottom: 0;
  }
  .emergency-actions {
    margin-top: 1rem;
  }
  .disease {
    padding: 0.9rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
  }
  .disease .progress {
    margin-top: 0.5rem;
  }
  ol.trace {
    margin: 0;
    padding-left: 1.2rem;
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
  }
  .yes {
    color: var(--primary-700);
  }
</style>
