<script lang="ts">
  import { onMount } from 'svelte';
  import type { TriageCode } from '../../../shared/types';
  import { errorMessage } from '../../lib/api';
  import {
    DISEASE_OPTIONS,
    DURATION_OPERATORS,
    PARAMETER_OPTIONS,
    TRIAGE_OPTIONS,
    fetchPakarClinicalDrafts,
    parameterTypeFor,
    savePakarClinicalDraft,
    submitPakarClinicalDraft,
    type ClinicalRuleCondition,
    type PakarClinicalDraft,
  } from '../../lib/pakarClinicalContent';

  let drafts = $state<PakarClinicalDraft[]>([]);
  let selectedCode = $state<string>('P01');
  let loading = $state(true);
  let loadError = $state<string | null>(null);

  // Editable form state for currently selected condition
  let conditions = $state<ClinicalRuleCondition[]>([]);
  let conclusionDisease = $state<string>('P01');
  let conclusionTriage = $state<TriageCode>('T2');
  let durationInput = $state<string>('14');
  let symptomQuestion = $state<string>('');
  let selfCareEducation = $state<string>('');

  let savingDraft = $state(false);
  let submitting = $state(false);
  let notice = $state<string | null>(null);
  let formError = $state<string | null>(null);
  let fieldErrors = $state<Record<string, string>>({});

  const currentDraft = $derived(drafts.find((d) => d.code === selectedCode) ?? null);

  function hydrateForm(draft: PakarClinicalDraft) {
    conditions = draft.conditions.map((c) => ({ ...c }));
    if (conditions.length === 0) {
      conditions = [
        {
          id: `c-${Date.now()}`,
          parameter: PARAMETER_OPTIONS[0].label,
          tipe: 'gejala',
          operator: 'EQ',
          nilai: 'Ya',
        },
      ];
    }
    conclusionDisease = draft.conclusionDisease;
    conclusionTriage = draft.conclusionTriage;
    durationInput = String(draft.durationThresholdDays);
    symptomQuestion = draft.symptomQuestion;
    selfCareEducation = draft.selfCareEducation;
    fieldErrors = {};
    formError = null;
  }

  async function loadAllDrafts() {
    loading = true;
    loadError = null;
    try {
      const list = await fetchPakarClinicalDrafts();
      drafts = list;
      const active = list.find((d) => d.code === selectedCode) ?? list[0];
      if (active) {
        selectedCode = active.code;
        hydrateForm(active);
      }
    } catch (err) {
      loadError = errorMessage(err);
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void loadAllDrafts();
  });

  function handleConditionSelect(nextCode: string) {
    selectedCode = nextCode;
    notice = null;
    const found = drafts.find((d) => d.code === nextCode);
    if (found) hydrateForm(found);
  }

  function addConditionRow() {
    const hasDuration = conditions.some((c) => c.tipe === 'durasi');
    const nextParam = hasDuration ? PARAMETER_OPTIONS[1] : PARAMETER_OPTIONS[PARAMETER_OPTIONS.length - 1];
    conditions = [
      ...conditions,
      {
        id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        parameter: nextParam.label,
        tipe: nextParam.tipe,
        operator: nextParam.tipe === 'durasi' ? 'GT' : 'EQ',
        nilai: nextParam.tipe === 'durasi' ? String(Math.max(0, Number(durationInput) || 14)) : 'Ya',
      },
    ];
    formError = null;
    notice = null;
  }

  function removeConditionRow(index: number) {
    if (index === 0 || conditions.length <= 1) return;
    conditions = conditions.filter((_, i) => i !== index);
    formError = null;
  }

  function handleParameterChange(index: number, newParam: string) {
    const tipe = parameterTypeFor(newParam);
    conditions = conditions.map((row, i) => {
      if (i !== index) return row;
      return {
        ...row,
        parameter: newParam,
        tipe,
        operator: tipe === 'durasi' ? 'GT' : 'EQ',
        nilai: tipe === 'durasi' ? (Number.isFinite(Number(row.nilai)) && row.nilai ? row.nilai : '14') : 'Ya',
      };
    });
    formError = null;
  }

  function handleSymptomAnswerChange(index: number, value: string) {
    conditions = conditions.map((row, i) => (i === index ? { ...row, operator: 'EQ', nilai: value } : row));
    formError = null;
  }

  function handleDurationOperatorChange(index: number, op: string) {
    conditions = conditions.map((row, i) => (i === index ? { ...row, operator: op } : row));
    formError = null;
  }

  function handleDurationValueChange(index: number, val: string) {
    conditions = conditions.map((row, i) => (i === index ? { ...row, nilai: val } : row));
    formError = null;
  }

  function clearFieldError(key: string) {
    if (fieldErrors[key]) {
      const next = { ...fieldErrors };
      delete next[key];
      fieldErrors = next;
    }
    if (formError) formError = null;
  }

  function parseDuration(): number | null {
    const trimmed = durationInput.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0 || n > 365) return null;
    return n;
  }

  function validateForSubmit(): boolean {
    const errs: Record<string, string> = {};

    if (conditions.length === 0) {
      errs.rules = 'Minimal harus terdapat 1 kondisi IF pada Pembuat Aturan Klinis.';
    } else {
      for (let i = 0; i < conditions.length; i += 1) {
        const c = conditions[i];
        const tag = i === 0 ? 'IF' : `AND #${i}`;
        if (!c.parameter.trim() || !c.operator.trim() || !c.nilai.trim()) {
          errs.rules = `Kondisi ${tag} belum lengkap.`;
          break;
        }
        if (c.tipe === 'durasi') {
          const v = Number(c.nilai);
          if (!Number.isFinite(v) || !Number.isInteger(v) || v < 0) {
            errs.rules = `Nilai durasi pada kondisi ${tag} harus berupa angka bulat >= 0.`;
            break;
          }
        }
      }
    }

    if (!conclusionDisease || !conclusionTriage) {
      errs.then = 'Kesimpulan THEN (dugaan kondisi dan tingkat triase) wajib dipilih.';
    }

    if (parseDuration() === null) {
      errs.duration = 'Ambang batas durasi harus berupa angka bulat valid (0–365 hari).';
    }

    if (!symptomQuestion.trim()) {
      errs.symptomQuestion = 'Pertanyaan gejala wajib diisi.';
    }

    if (!selfCareEducation.trim()) {
      errs.selfCareEducation = 'Teks edukasi perawatan mandiri wajib diisi.';
    }

    fieldErrors = errs;
    if (Object.keys(errs).length > 0) {
      formError = 'Periksa kembali kelengkapan aturan dan field konten klinis sebelum mengirim untuk publikasi.';
      return false;
    }
    return true;
  }

  function syncDraftIntoList(updated: PakarClinicalDraft) {
    drafts = drafts.map((d) => (d.code === updated.code ? updated : d));
  }

  async function handleSaveDraft() {
    if (!currentDraft || savingDraft || submitting) return;
    notice = null;
    formError = null;
    fieldErrors = {};

    const dur = parseDuration();
    if (dur === null) {
      fieldErrors = { duration: 'Ambang batas durasi harus berupa angka bulat valid (0–365 hari).' };
      formError = 'Ambang batas durasi harus berupa angka bulat >= 0.';
      return;
    }

    savingDraft = true;
    try {
      const res = await savePakarClinicalDraft(currentDraft.code, {
        conditions,
        conclusionDisease,
        conclusionTriage,
        durationThresholdDays: dur,
        symptomQuestion,
        selfCareEducation,
      });
      syncDraftIntoList(res.item);
      notice = res.message;
    } catch (err) {
      formError = errorMessage(err);
    } finally {
      savingDraft = false;
    }
  }

  async function handleSubmitForPublish() {
    if (!currentDraft || savingDraft || submitting) return;
    notice = null;
    formError = null;
    if (!validateForSubmit()) return;

    const dur = parseDuration()!;
    submitting = true;
    try {
      const res = await submitPakarClinicalDraft(currentDraft.code, {
        conditions,
        conclusionDisease,
        conclusionTriage,
        durationThresholdDays: dur,
        symptomQuestion: symptomQuestion.trim(),
        selfCareEducation: selfCareEducation.trim(),
      });
      syncDraftIntoList(res.item);
      notice = res.message;
    } catch (err) {
      formError = errorMessage(err);
    } finally {
      submitting = false;
    }
  }
</script>

<section class="editor-section" aria-labelledby="editor-heading">
  <div class="section-top">
    <div class="section-copy">
      <div class="title-row">
        <h2 id="editor-heading">Edit Konten Klinis (Draf)</h2>
        {#if currentDraft}
          <span
            class="status-badge"
            class:validated={currentDraft.status === 'Tervalidasi'}
            class:draft={currentDraft.status === 'Draf'}
          >
            {currentDraft.status === 'Tervalidasi' ? 'Terkirim / Tervalidasi' : 'Draf'}
          </span>
        {/if}
      </div>
      <p>
        Susun aturan logika klinis, ambang batas durasi, pertanyaan gejala, dan teks edukasi mandiri sebelum dikirim ke
        Admin untuk publikasi.
      </p>
    </div>

    {#if drafts.length > 0}
      <label class="condition-picker">
        <span>Kondisi:</span>
        <select
          aria-label="Pilih kondisi pencernaan"
          value={selectedCode}
          disabled={savingDraft || submitting}
          onchange={(e) => handleConditionSelect(e.currentTarget.value)}
        >
          {#each drafts as d (d.code)}
            <option value={d.code}>{d.name} ({d.draftVersion})</option>
          {/each}
        </select>
      </label>
    {/if}
  </div>

  {#if notice}
    <div class="toast success" role="status" aria-live="polite">
      <div class="toast-body">
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="10" r="8.25" stroke="currentColor" stroke-width="1.6" />
          <path d="M6.75 10.25L9 12.5L13.5 7.75" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span>{notice}</span>
      </div>
      <button type="button" class="toast-close" aria-label="Tutup notifikasi" onclick={() => (notice = null)}>
        &times;
      </button>
    </div>
  {/if}

  {#if formError || loadError}
    <div class="toast danger" role="alert">
      <div class="toast-body">
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="10" r="8.25" stroke="currentColor" stroke-width="1.6" />
          <path d="M10 6.25V10.75" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
          <circle cx="10" cy="13.5" r="0.95" fill="currentColor" />
        </svg>
        <span>{formError ?? loadError}</span>
      </div>
      {#if loadError}
        <button type="button" class="retry-btn" onclick={loadAllDrafts}>Muat ulang</button>
      {/if}
    </div>
  {/if}

  {#if loading && !currentDraft}
    <div class="editor-card skeleton-card" aria-busy="true" aria-label="Memuat editor konten klinis">
      <div class="sk sk-lg"></div>
      <div class="sk sk-md"></div>
      <div class="sk sk-md"></div>
    </div>
  {:else if currentDraft}
    <div class="editor-card">
      <!-- Kotak Pembuat Aturan Klinis (Rule Builder) -->
      <div class="builder-box">
        <div class="builder-head">
          <div>
            <h3>Pembuat Aturan Klinis (Rule Builder)</h3>
            <p class="builder-sub">Rangkai premis gejala dan durasi untuk menentukan dugaan kondisi serta tingkat triase.</p>
          </div>
          <button
            type="button"
            class="add-cond-btn"
            disabled={savingDraft || submitting}
            onclick={addConditionRow}
          >
            + Tambah Kondisi
          </button>
        </div>

        <div class="rules-stack">
          {#each conditions as row, idx (row.id)}
            <div class="rule-row">
              {#if idx === 0}
                <span class="logic-badge if">IF</span>
              {:else}
                <span class="logic-badge and">AND</span>
              {/if}

              <select
                class="rule-select param"
                aria-label={`Parameter kondisi ${idx === 0 ? 'IF' : `AND ${idx}`}`}
                value={row.parameter}
                disabled={savingDraft || submitting}
                onchange={(e) => handleParameterChange(idx, e.currentTarget.value)}
              >
                {#each PARAMETER_OPTIONS as opt (opt.label)}
                  <option value={opt.label}>{opt.label}</option>
                {/each}
              </select>

              {#if row.tipe === 'gejala'}
                <select
                  class="rule-select val"
                  aria-label={`Nilai gejala kondisi ${idx + 1}`}
                  value={row.nilai}
                  disabled={savingDraft || submitting}
                  onchange={(e) => handleSymptomAnswerChange(idx, e.currentTarget.value)}
                >
                  <option value="Ya">Bernilai Ya</option>
                  <option value="Tidak">Bernilai Tidak</option>
                </select>
              {:else}
                <select
                  class="rule-select op"
                  aria-label={`Operator durasi kondisi ${idx + 1}`}
                  value={row.operator}
                  disabled={savingDraft || submitting}
                  onchange={(e) => handleDurationOperatorChange(idx, e.currentTarget.value)}
                >
                  {#each DURATION_OPERATORS as op (op.value)}
                    <option value={op.value}>{op.label}</option>
                  {/each}
                </select>

                <div class="unit-input-wrap">
                  <input
                    class="rule-num"
                    type="number"
                    min="0"
                    max="365"
                    step="1"
                    aria-label={`Nilai durasi hari kondisi ${idx + 1}`}
                    value={row.nilai}
                    disabled={savingDraft || submitting}
                    oninput={(e) => handleDurationValueChange(idx, e.currentTarget.value)}
                  />
                  <span class="unit-tag">hari</span>
                </div>
              {/if}

              {#if idx === 0 && conditions.length > 1}
                <span class="next-hint">AND lanjut ke kondisi berikut</span>
              {:else if idx > 0}
                <button
                  type="button"
                  class="remove-row-btn"
                  title="Hapus kondisi ini"
                  aria-label={`Hapus kondisi AND ${idx}`}
                  disabled={savingDraft || submitting}
                  onclick={() => removeConditionRow(idx)}
                >
                  <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="M6 6L14 14M14 6L6 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
                  </svg>
                </button>
              {/if}
            </div>
          {/each}

          <!-- Baris THEN -->
          <div class="rule-row then-row">
            <span class="logic-badge then">THEN</span>

            <select
              class="rule-select param"
              aria-label="Dugaan kondisi THEN"
              bind:value={conclusionDisease}
              disabled={savingDraft || submitting}
              onchange={() => clearFieldError('then')}
            >
              {#each DISEASE_OPTIONS as d (d.code)}
                <option value={d.code}>{d.label}</option>
              {/each}
            </select>

            <select
              class="rule-select triage"
              aria-label="Tingkat triase THEN"
              bind:value={conclusionTriage}
              disabled={savingDraft || submitting}
              onchange={() => clearFieldError('then')}
            >
              {#each TRIAGE_OPTIONS as t (t.code)}
                <option value={t.code}>{t.label}</option>
              {/each}
            </select>
          </div>
        </div>

        {#if fieldErrors.rules}
          <p class="field-error" role="alert">{fieldErrors.rules}</p>
        {/if}
        {#if fieldErrors.then}
          <p class="field-error" role="alert">{fieldErrors.then}</p>
        {/if}
      </div>

      <!-- Field Tambahan -->
      <div class="extra-fields">
        <div class="field-group short">
          <label for="ed-durasi">Ambang Batas Durasi (Hari)</label>
          <input
            id="ed-durasi"
            type="number"
            min="0"
            max="365"
            step="1"
            class:has-error={Boolean(fieldErrors.duration)}
            bind:value={durationInput}
            oninput={() => clearFieldError('duration')}
            disabled={savingDraft || submitting}
          />
          {#if fieldErrors.duration}
            <p class="field-error" role="alert">{fieldErrors.duration}</p>
          {/if}
        </div>

        <div class="field-group">
          <label for="ed-pertanyaan">Pertanyaan Gejala</label>
          <input
            id="ed-pertanyaan"
            type="text"
            placeholder="Tulis pertanyaan gejala dalam bahasa Indonesia yang mudah dipahami orang awam..."
            class:has-error={Boolean(fieldErrors.symptomQuestion)}
            bind:value={symptomQuestion}
            oninput={() => clearFieldError('symptomQuestion')}
            disabled={savingDraft || submitting}
          />
          {#if fieldErrors.symptomQuestion}
            <p class="field-error" role="alert">{fieldErrors.symptomQuestion}</p>
          {/if}
        </div>

        <div class="field-group">
          <label for="ed-edukasi">Teks Edukasi Perawatan Mandiri</label>
          <textarea
            id="ed-edukasi"
            rows="4"
            placeholder="Tulis panduan edukasi perawatan mandiri non-farmakologis (tanpa rekomendasi obat/dosis)..."
            class:has-error={Boolean(fieldErrors.selfCareEducation)}
            bind:value={selfCareEducation}
            oninput={() => clearFieldError('selfCareEducation')}
            disabled={savingDraft || submitting}
          ></textarea>
          {#if fieldErrors.selfCareEducation}
            <p class="field-error" role="alert">{fieldErrors.selfCareEducation}</p>
          {/if}
        </div>
      </div>

      <!-- Footer Aksi Kartu -->
      <footer class="card-footer">
        <p class="footer-note">Perubahan akan ditinjau dan dipublikasikan oleh Admin setelah validasi.</p>

        <div class="footer-actions">
          <button
            type="button"
            class="btn-draft"
            disabled={savingDraft || submitting}
            onclick={handleSaveDraft}
          >
            {savingDraft ? 'Menyimpan...' : 'Simpan Draf'}
          </button>
          <button
            type="button"
            class="btn-submit"
            disabled={savingDraft || submitting}
            onclick={handleSubmitForPublish}
          >
            {submitting ? 'Mengirim...' : 'Kirim untuk Publikasi'}
          </button>
        </div>
      </footer>
    </div>
  {/if}
</section>

<style>
  .editor-section {
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .section-top {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem 1.25rem;
    flex-wrap: wrap;
  }

  .section-copy {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .title-row {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
  }

  .section-copy h2 {
    margin: 0;
    font-size: 1.15rem;
    font-weight: 700;
    color: #1f2933;
    letter-spacing: -0.01em;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .section-copy p {
    margin: 0;
    font-size: 0.88rem;
    color: #616e7c;
    max-width: 68ch;
  }

  .status-badge {
    display: inline-flex;
    align-items: center;
    padding: 0.22rem 0.66rem;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 700;
  }

  .status-badge.draft {
    background: #f1f5f9;
    color: #52606d;
    border: 1px solid #dce3ea;
  }

  .status-badge.validated {
    background: #e6f4f3;
    color: #0e7c7b;
    border: 1px solid #b8dfdd;
  }

  .condition-picker {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    font-size: 0.85rem;
    font-weight: 600;
    color: #52606d;
  }

  .condition-picker select {
    min-height: 40px;
    height: 40px;
    padding: 0.35rem 2rem 0.35rem 0.85rem;
    border: 1.5px solid #dce3ea;
    border-radius: 9px;
    background: #ffffff;
    color: #1f2933;
    font: 600 0.86rem/1.2 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    width: auto;
    min-width: 235px;
    cursor: pointer;
  }

  .condition-picker select:focus {
    outline: none;
    border-color: #0e7c7b;
    box-shadow: 0 0 0 3px rgba(14, 124, 123, 0.14);
  }

  .toast {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.85rem 1.05rem;
    border-radius: 11px;
    font-size: 0.88rem;
    font-weight: 600;
  }

  .toast.success {
    background: #e8f5e9;
    border: 1px solid #c8e6c9;
    color: #2e7d32;
  }

  .toast.danger {
    background: #fdecea;
    border: 1px solid #f5c6cb;
    color: #c62828;
  }

  .toast-body {
    display: flex;
    align-items: center;
    gap: 0.55rem;
  }

  .toast-body svg {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
  }

  .toast-close {
    border: none;
    background: none;
    color: inherit;
    font-size: 1.25rem;
    line-height: 1;
    cursor: pointer;
    padding: 0 0.25rem;
  }

  .retry-btn {
    border: 1px solid currentColor;
    background: #ffffff;
    color: inherit;
    border-radius: 7px;
    padding: 0.35rem 0.7rem;
    font: 600 0.8rem var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
  }

  .editor-card {
    background: #ffffff;
    border: 1px solid #e4e9ef;
    border-radius: 16px;
    padding: 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
    box-shadow: 0 1px 3px rgba(31, 41, 51, 0.03);
  }

  /* Rule Builder */
  .builder-box {
    background: #f8fafc;
    border: 1px solid #e4e9ef;
    border-radius: 14px;
    padding: 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .builder-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .builder-head h3 {
    margin: 0 0 0.2rem;
    font-size: 0.98rem;
    font-weight: 700;
    color: #1f2933;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .builder-sub {
    margin: 0;
    font-size: 0.82rem;
    color: #616e7c;
  }

  .add-cond-btn {
    border: 1.5px solid #0e7c7b;
    background: #ffffff;
    color: #0e7c7b;
    border-radius: 9px;
    padding: 0.48rem 0.9rem;
    font: 700 0.82rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
    transition: background-color 0.15s ease;
    white-space: nowrap;
  }

  .add-cond-btn:hover:not(:disabled) {
    background: #e6f4f3;
  }

  .add-cond-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .rules-stack {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  .rule-row {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
    background: #ffffff;
    border: 1px solid #e4e9ef;
    border-radius: 11px;
    padding: 0.72rem 0.85rem;
  }

  .rule-row.then-row {
    background: #fffcf5;
    border-color: #f3dfb5;
  }

  .logic-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 54px;
    height: 30px;
    padding: 0 0.6rem;
    border-radius: 7px;
    font-size: 0.76rem;
    font-weight: 800;
    letter-spacing: 0.04em;
    flex-shrink: 0;
  }

  .logic-badge.if {
    background: #0e7c7b;
    color: #ffffff;
  }

  .logic-badge.and {
    background: #eef2f6;
    color: #334e68;
    border: 1px solid #dce3ea;
  }

  .logic-badge.then {
    background: #e08e0b;
    color: #ffffff;
  }

  .rule-select {
    min-height: 38px;
    height: 38px;
    padding: 0.3rem 0.75rem;
    border: 1px solid #dce3ea;
    border-radius: 8px;
    background: #ffffff;
    color: #1f2933;
    font: 500 0.86rem/1.2 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    width: auto;
  }

  .rule-select.param {
    flex: 1.4;
    min-width: 220px;
  }

  .rule-select.val,
  .rule-select.op {
    min-width: 150px;
  }

  .rule-select.triage {
    flex: 1.2;
    min-width: 230px;
  }

  .rule-select:focus,
  .rule-num:focus {
    outline: none;
    border-color: #0e7c7b;
    box-shadow: 0 0 0 3px rgba(14, 124, 123, 0.14);
  }

  .unit-input-wrap {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }

  .rule-num {
    width: 82px;
    min-height: 38px;
    height: 38px;
    padding: 0.3rem 0.65rem;
    border: 1px solid #dce3ea;
    border-radius: 8px;
    background: #ffffff;
    color: #1f2933;
    font: 600 0.88rem/1.2 var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .unit-tag {
    font-size: 0.82rem;
    font-weight: 600;
    color: #616e7c;
  }

  .next-hint {
    margin-left: auto;
    font-size: 0.76rem;
    font-weight: 600;
    color: #0e7c7b;
    background: #e6f4f3;
    padding: 0.24rem 0.6rem;
    border-radius: 999px;
    white-space: nowrap;
  }

  .remove-row-btn {
    margin-left: auto;
    width: 32px;
    height: 32px;
    border-radius: 8px;
    border: 1px solid #f5c6cb;
    background: #ffffff;
    color: #c62828;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
  }

  .remove-row-btn:hover:not(:disabled) {
    background: #fdecea;
  }

  .remove-row-btn svg {
    width: 15px;
    height: 15px;
  }

  /* Field Tambahan */
  .extra-fields {
    display: flex;
    flex-direction: column;
    gap: 1.05rem;
  }

  .field-group {
    display: flex;
    flex-direction: column;
    gap: 0.38rem;
  }

  .field-group.short {
    max-width: 260px;
  }

  .field-group label {
    font-size: 0.86rem;
    font-weight: 700;
    color: #1f2933;
  }

  .field-group input,
  .field-group textarea {
    width: 100%;
    padding: 0.65rem 0.88rem;
    border: 1.5px solid #dce3ea;
    border-radius: 10px;
    background: #ffffff;
    color: #1f2933;
    font: 400 0.9rem/1.5 var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .field-group input {
    min-height: 44px;
  }

  .field-group textarea {
    min-height: 104px;
    resize: vertical;
  }

  .field-group input:focus,
  .field-group textarea:focus {
    outline: none;
    border-color: #0e7c7b;
    box-shadow: 0 0 0 3px rgba(14, 124, 123, 0.14);
  }

  .field-group input.has-error,
  .field-group textarea.has-error {
    border-color: #c62828;
    background: #fffafa;
  }

  .field-error {
    margin: 0;
    font-size: 0.8rem;
    font-weight: 600;
    color: #c62828;
  }

  /* Footer Aksi Kartu */
  .card-footer {
    padding-top: 1.15rem;
    border-top: 1px solid #eef2f6;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.85rem 1.25rem;
    flex-wrap: wrap;
  }

  .footer-note {
    margin: 0;
    font-size: 0.83rem;
    color: #616e7c;
  }

  .footer-actions {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
  }

  .btn-draft {
    min-height: 42px;
    padding: 0.58rem 1.1rem;
    border-radius: 9px;
    border: 1.5px solid #cbd5e1;
    background: #ffffff;
    color: #334e68;
    font: 600 0.88rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
    transition: background-color 0.15s ease;
  }

  .btn-draft:hover:not(:disabled) {
    background: #f5f7fa;
  }

  .btn-submit {
    min-height: 42px;
    padding: 0.58rem 1.2rem;
    border-radius: 9px;
    border: none;
    background: #0e7c7b;
    color: #ffffff;
    font: 600 0.88rem/1 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
    transition: background-color 0.15s ease;
  }

  .btn-submit:hover:not(:disabled) {
    background: #0b6362;
  }

  .btn-draft:disabled,
  .btn-submit:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  /* Skeleton */
  .skeleton-card {
    pointer-events: none;
  }

  .sk {
    border-radius: 10px;
    background: linear-gradient(90deg, #edf1f5 25%, #f6f8fa 50%, #edf1f5 75%);
    background-size: 200% 100%;
    animation: ed-shimmer 1.3s ease infinite;
  }

  .sk-lg {
    height: 180px;
  }

  .sk-md {
    height: 54px;
  }

  @keyframes ed-shimmer {
    from {
      background-position: 200% 0;
    }
    to {
      background-position: -200% 0;
    }
  }
</style>
