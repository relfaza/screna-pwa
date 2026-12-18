<script lang="ts">
  import { onMount } from 'svelte';
  import type { KnowledgeBase, ScreeningResult, SymptomInfo } from '../../shared/types';
  import {
    COMPLAINT_CATEGORIES,
    isVulnerableByAge,
    redFlagQuestions,
    symptomQuestionsFor,
    type ComplaintCategoryCode,
  } from '../../shared/complaints';
  import ResultView from '../components/ResultView.svelte';
  import { api, errorMessage } from '../lib/api';
  import { loadKb } from '../lib/kb.svelte';
  import { session } from '../lib/session.svelte';
  import { go } from '../lib/router.svelte';

  type Step = 'kategori' | 'redflag' | 'konteks' | 'gejala' | 'proses' | 'hasil';

  let kb = $state<KnowledgeBase | null>(null);
  let loadError = $state<string | null>(null);

  let step = $state<Step>('kategori');
  let category = $state<ComplaintCategoryCode | null>(null);
  let answers = $state<Record<string, boolean>>({});
  let rfIndex = $state(0);
  let gIndex = $state(0);
  let showExplain = $state(false);

  let durationDays = $state<number | null>(null);
  let customDuration = $state('');
  let isVulnerable = $state(false);
  let hasAlarmSigns = $state(false);

  let startedAt = 0;
  let durationSeconds = 0;
  let result = $state<ScreeningResult | null>(null);
  let submitError = $state<string | null>(null);

  let consent = $state(false);
  let saving = $state(false);
  let savedId = $state<number | null>(null);
  let saveError = $state<string | null>(null);

  const rfQuestions = $derived<SymptomInfo[]>(kb ? redFlagQuestions(kb) : []);
  const gQuestions = $derived<SymptomInfo[]>(kb && category ? symptomQuestionsFor(kb, category) : []);
  const f01 = $derived(kb?.contextFacts?.find((f) => f.code === 'F01'));
  const f02 = $derived(kb?.contextFacts?.find((f) => f.code === 'F02'));
  const f03 = $derived(kb?.contextFacts?.find((f) => f.code === 'F03'));
  const totalSteps = $derived(rfQuestions.length + 1 + gQuestions.length);
  const doneSteps = $derived(
    step === 'kategori'
      ? 0
      : step === 'redflag'
        ? rfIndex
        : step === 'konteks'
          ? rfQuestions.length
          : step === 'gejala'
            ? rfQuestions.length + 1 + gIndex
            : totalSteps
  );
  const progress = $derived(totalSteps ? Math.round((doneSteps / totalSteps) * 100) : 0);
  const isPasien = $derived(session.user?.peran === 'pasien');

  onMount(async () => {
    try {
      kb = await loadKb();
    } catch (e) {
      loadError = errorMessage(e);
    }
    const u = session.user;
    if (u?.peran === 'pasien') {
      isVulnerable = u.kelompokRentanManual || isVulnerableByAge(u.tahunLahir);
    }
  });

  function chooseCategory(code: ComplaintCategoryCode) {
    category = code;
    answers = {};
    rfIndex = 0;
    gIndex = 0;
    startedAt = Date.now();
    step = 'redflag';
    showExplain = false;
  }

  function answerRedFlag(value: boolean) {
    const q = rfQuestions[rfIndex];
    answers[q.code] = value;
    showExplain = false;
    if (value) {
      // Jalur darurat: tanda bahaya langsung diproses tanpa pertanyaan lain.
      void submit();
      return;
    }
    if (rfIndex + 1 < rfQuestions.length) rfIndex += 1;
    else step = 'konteks';
  }

  function answerSymptom(value: boolean) {
    const q = gQuestions[gIndex];
    answers[q.code] = value;
    showExplain = false;
    if (gIndex + 1 < gQuestions.length) gIndex += 1;
    else void submit();
  }

  function back() {
    showExplain = false;
    if (step === 'redflag') {
      if (rfIndex > 0) rfIndex -= 1;
      else step = 'kategori';
    } else if (step === 'konteks') {
      step = 'redflag';
      rfIndex = rfQuestions.length - 1;
    } else if (step === 'gejala') {
      if (gIndex > 0) gIndex -= 1;
      else step = 'konteks';
    }
  }

  function pickDuration(v: number) {
    durationDays = v;
    customDuration = '';
  }

  function applyCustomDuration() {
    const n = Number(customDuration);
    if (customDuration !== '' && Number.isFinite(n) && n >= 0 && n <= 365) durationDays = Math.round(n);
  }

  function confirmContext() {
    applyCustomDuration();
    if (durationDays === null) return;
    step = 'gejala';
    gIndex = 0;
  }

  async function submit() {
    step = 'proses';
    submitError = null;
    durationSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    try {
      result = await api.post<ScreeningResult>('/api/screening/infer', {
        answers,
        durationDays: durationDays ?? 0,
        isVulnerable,
        hasAlarmSigns,
      });
      step = 'hasil';
    } catch (e) {
      submitError = errorMessage(e);
    }
  }

  async function save() {
    if (!consent || !category) return;
    saving = true;
    saveError = null;
    try {
      const res = await api.post<{ id: number; result: ScreeningResult }>('/api/screenings', {
        complaintCategory: category,
        answers,
        durationDays: durationDays ?? 0,
        isVulnerable,
        hasAlarmSigns,
        durationSeconds,
        consent: true,
      });
      savedId = res.id;
      result = res.result;
    } catch (e) {
      saveError = errorMessage(e);
    } finally {
      saving = false;
    }
  }

  function restart() {
    step = 'kategori';
    category = null;
    answers = {};
    result = null;
    savedId = null;
    consent = false;
    durationDays = null;
    customDuration = '';
    hasAlarmSigns = false;
  }
</script>

<div class="container narrow stack">
  {#if loadError}
    <div class="alert danger">{loadError}</div>
  {:else if !kb}
    <div class="spinner" aria-label="Memuat"></div>
  {:else}
    {#if step !== 'kategori' && step !== 'hasil' && step !== 'proses'}
      <div class="stack tight">
        <div class="row between small muted">
          <span>{COMPLAINT_CATEGORIES.find((c) => c.code === category)?.label}</span>
          <span>{progress}%</span>
        </div>
        <div class="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <span style="width:{progress}%"></span>
        </div>
      </div>
    {/if}

    {#if step === 'kategori'}
      <div>
        <h1>Apa keluhan utama Anda?</h1>
        <p class="muted">Pilih yang paling sesuai. Skrining memakan waktu sekitar 1–3 menit.</p>
      </div>
      <div class="stack tight">
        {#each COMPLAINT_CATEGORIES as c (c.code)}
          <button class="choice" onclick={() => chooseCategory(c.code)}>
            <span class="title">{c.icon} {c.label}</span>
            <span class="small muted">{c.hint}</span>
          </button>
        {/each}
      </div>
      <div class="alert info small">
        Mengalami muntah darah, BAB hitam, sangat lemas, atau nyeri perut hebat? Jangan menunggu — <a href="tel:119"
          >hubungi 119</a
        > atau segera ke IGD.
      </div>
    {:else if step === 'redflag'}
      {@const q = rfQuestions[rfIndex]}
      <div class="card">
        <span class="badge red">Tanda bahaya · {rfIndex + 1}/{rfQuestions.length}</span>
        <h2 class="question">{q.question}</h2>
        <button class="btn ghost sm" onclick={() => (showExplain = !showExplain)}>
          {showExplain ? 'Sembunyikan penjelasan' : 'Apa maksudnya?'}
        </button>
        {#if showExplain}<p class="small muted mt">{q.explanation}</p>{/if}
        <div class="answer-row">
          <button class="btn big danger" onclick={() => answerRedFlag(true)}>Ya</button>
          <button class="btn big secondary" onclick={() => answerRedFlag(false)}>Tidak</button>
        </div>
      </div>
      <button class="btn ghost" onclick={back}>← Kembali</button>
    {:else if step === 'konteks'}
      <div class="card stack">
        <div>
          <h2>{f01?.label ?? 'Durasi gejala'}</h2>
          <p class="small muted">Sejak kapan keluhan ini dirasakan?</p>
          <div class="row" style="gap:.5rem">
            {#each f01?.quickChips ?? [] as chip (chip.label)}
              <button
                class="choice chipbtn"
                class:selected={durationDays === chip.value && customDuration === ''}
                onclick={() => pickDuration(chip.value)}>{chip.label}</button
              >
            {/each}
          </div>
          <label class="field mt">
            <span>Atau isi jumlah hari <span class="hint">(0–365)</span></span>
            <input
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              maxlength="3"
              bind:value={customDuration}
              oninput={applyCustomDuration}
              placeholder="contoh: 4"
            />
          </label>
        </div>
        <label class="check">
          <input type="checkbox" bind:checked={isVulnerable} />
          <span><strong>{f02?.label ?? 'Kelompok rentan'}</strong><br /><span class="small muted">{f02?.description}</span></span>
        </label>
        <label class="check">
          <input type="checkbox" bind:checked={hasAlarmSigns} />
          <span><strong>{f03?.label ?? 'Tanda waspada'}</strong><br /><span class="small muted">{f03?.description}</span></span>
        </label>
        <button class="btn big block" disabled={durationDays === null} onclick={confirmContext}>Lanjut</button>
      </div>
      <button class="btn ghost" onclick={back}>← Kembali</button>
    {:else if step === 'gejala'}
      {@const q = gQuestions[gIndex]}
      <div class="card">
        <span class="badge">Gejala · {gIndex + 1}/{gQuestions.length}</span>
        <h2 class="question">{q.question}</h2>
        <button class="btn ghost sm" onclick={() => (showExplain = !showExplain)}>
          {showExplain ? 'Sembunyikan penjelasan' : 'Apa maksudnya?'}
        </button>
        {#if showExplain}<p class="small muted mt">{q.explanation}</p>{/if}
        <div class="answer-row">
          <button class="btn big" onclick={() => answerSymptom(true)}>Ya</button>
          <button class="btn big secondary" onclick={() => answerSymptom(false)}>Tidak</button>
        </div>
      </div>
      <button class="btn ghost" onclick={back}>← Kembali</button>
    {:else if step === 'proses'}
      {#if submitError}
        <div class="alert danger">{submitError}</div>
        <div class="row">
          <button class="btn" onclick={submit}>Coba lagi</button>
          <button class="btn secondary" onclick={restart}>Mulai ulang</button>
        </div>
      {:else}
        <div class="spinner" aria-label="Menganalisis"></div>
        <p class="center muted">Menganalisis jawaban Anda…</p>
      {/if}
    {:else if step === 'hasil' && result}
      <h1>Hasil skrining</h1>
      <ResultView {result} />

      <div class="card stack">
        {#if savedId}
          <div class="alert ok">Hasil tersimpan di riwayat Anda.</div>
          <div class="row">
            <button class="btn" onclick={() => go(`/riwayat/${savedId}`)}>Buka & bagikan ke dokter</button>
            <button class="btn secondary" onclick={restart}>Skrining baru</button>
          </div>
        {:else if isPasien}
          <h3>Simpan ke riwayat</h3>
          <label class="check">
            <input type="checkbox" bind:checked={consent} />
            <span>
              Saya setuju jawaban, hasil, dan jejak penalaran skrining ini disimpan di akun saya untuk riwayat, pengingat
              cek ulang, dan (bila saya pilih) dibagikan ke dokter. Saya dapat menghapusnya kapan saja.
            </span>
          </label>
          {#if saveError}<div class="alert danger">{saveError}</div>{/if}
          <div class="row">
            <button class="btn" disabled={!consent || saving} onclick={save}>
              {saving ? 'Menyimpan…' : 'Simpan hasil'}
            </button>
            <button class="btn secondary" onclick={restart}>Skrining baru</button>
          </div>
        {:else}
          <p class="small muted" style="margin:0">
            {#if !session.user}
              <a href="#/masuk">Masuk</a> atau <a href="#/daftar">daftar</a> sebagai pasien untuk menyimpan riwayat dan
              membagikan hasil ke dokter.
            {:else}
              Penyimpanan riwayat hanya tersedia untuk akun pasien.
            {/if}
          </p>
          <div><button class="btn secondary" onclick={restart}>Skrining baru</button></div>
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .question {
    margin: 0.8rem 0 0.4rem;
    font-size: 1.25rem;
  }
  .answer-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
    margin-top: 1.25rem;
  }
  .chipbtn {
    width: auto;
    padding: 0.55rem 0.9rem;
    font-weight: 600;
  }
</style>
