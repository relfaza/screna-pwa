<script lang="ts">
  import { onMount } from 'svelte';
  import type { KbVersionDetail, KbVersionMeta } from '../../../shared/api';
  import type { RegressionReport, RuleType } from '../../../shared/types';
  import { formatExpression } from '../../../shared/expression';
  import { MOBILE_DEFAULT_PATHWAYS, SCREENING_CATEGORIES } from '../../../shared/mobileScreeningPreset';
  import { api, errorMessage } from '../../lib/api';
  import { formatWibTimestamp } from '../../lib/adminOverview';

  interface Props {
    searchQuery?: string;
    onDataChanged?: () => void;
  }

  let { searchQuery = '', onDataChanged }: Props = $props();

  let versions = $state<KbVersionMeta[]>([]);
  let inspectedDetail = $state<KbVersionDetail | null>(null);
  let inspectTab = $state<'pertanyaan' | 'aturan'>('pertanyaan');
  let ruleFilter = $state<'ALL' | RuleType>('ALL');
  let loading = $state(true);
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);

  let busyVersion = $state<number | null>(null);
  let lastRegression = $state<{ versi: number; report: RegressionReport } | null>(null);
  let publishTarget = $state<KbVersionMeta | null>(null);
  let publishBusy = $state(false);
  let reviseTarget = $state<KbVersionMeta | null>(null);
  let reviseReason = $state('');
  let reviseBusy = $state(false);

  const publishedVersion = $derived(versions.find((v) => v.status === 'PUBLISHED') ?? null);
  const openVersion = $derived(versions.find((v) => v.status === 'DRAFT' || v.status === 'VALIDATED') ?? null);

  const filteredVersions = $derived.by(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return versions;
    return versions.filter((v) => {
      const text = `v${v.versi} ${v.status} ${v.catatan ?? ''} ${v.divalidasiDokter ?? ''}`.toLowerCase();
      return text.includes(q);
    });
  });

  function statusLabel(status: KbVersionMeta['status']): string {
    switch (status) {
      case 'PUBLISHED':
        return 'Terbit (Aktif di Android)';
      case 'VALIDATED':
        return 'Tervalidasi Empat Mata';
      case 'DRAFT':
        return 'Draf Pakar';
      default:
        return 'Arsip';
    }
  }

  const filteredRules = $derived.by(() => {
    const rules = inspectedDetail?.rules ?? [];
    const q = searchQuery.trim().toLowerCase();
    return rules.filter((r) => {
      if (ruleFilter !== 'ALL' && r.type !== ruleFilter) return false;
      if (!q) return true;
      const hay = `${r.code} ${r.type} ${formatExpression(r.premises)} ${r.conclusion} ${r.conclusionLabel}`.toLowerCase();
      return hay.includes(q);
    });
  });

  async function inspectVersionRules(versi: number) {
    try {
      inspectedDetail = await api.get<KbVersionDetail>(`/api/kb-admin/versions/${versi}`);
    } catch (err) {
      error = errorMessage(err);
    }
  }

  async function loadVersions() {
    loading = true;
    error = null;
    try {
      versions = await api.get<KbVersionMeta[]>('/api/kb-admin/versions');
      const target =
        versions.find((v) => v.versi === inspectedDetail?.meta.versi) ??
        versions.find((v) => v.status === 'PUBLISHED') ??
        versions[0];
      if (target) {
        await inspectVersionRules(target.versi);
      }
    } catch (err) {
      error = errorMessage(err);
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void loadVersions();
  });

  async function handleRunRegression(v: KbVersionMeta) {
    if (busyVersion !== null) return;
    busyVersion = v.versi;
    error = null;
    notice = null;
    try {
      const report = await api.post<RegressionReport>(`/api/kb-admin/versions/${v.versi}/regression`);
      lastRegression = { versi: v.versi, report };
      await loadVersions();
      onDataChanged?.();
      if (report.passed) {
        notice = `Uji regresi KB v${v.versi} LULUS: akurasi triase ${report.triageAccuracy}%, sensitivitas red flag ${report.redFlagSensitivity}%.`;
      } else {
        error = `Uji regresi KB v${v.versi} GAGAL. Publikasi ditahan hingga Ahli Pakar melakukan revisi.`;
      }
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busyVersion = null;
    }
  }

  function canPublish(v: KbVersionMeta): boolean {
    return v.status === 'VALIDATED' && v.ujiRegresiLulus;
  }

  async function confirmPublish() {
    if (!publishTarget || publishBusy) return;
    publishBusy = true;
    error = null;
    notice = null;
    const target = publishTarget;
    try {
      await api.post(`/api/kb-admin/versions/${target.versi}/publish`);
      publishTarget = null;
      notice = `Basis Pengetahuan v${target.versi} berhasil diterbitkan dan langsung aktif untuk aplikasi Android Screna.`;
      await loadVersions();
      onDataChanged?.();
    } catch (err) {
      error = errorMessage(err);
      publishTarget = null;
    } finally {
      publishBusy = false;
    }
  }

  async function confirmRevise(e: SubmitEvent) {
    e.preventDefault();
    if (!reviseTarget || reviseBusy) return;
    const alasan = reviseReason.trim();
    if (alasan.length < 5) {
      error = 'Tuliskan catatan revisi minimal 5 karakter agar Ahli Pakar tahu bagian yang perlu diperbaiki.';
      return;
    }
    reviseBusy = true;
    error = null;
    notice = null;
    const target = reviseTarget;
    try {
      await api.post(`/api/kb-admin/versions/${target.versi}/reject`, { alasan });
      reviseTarget = null;
      reviseReason = '';
      notice = `KB v${target.versi} dikembalikan ke status Draf dengan catatan revisi untuk Ahli Pakar.`;
      await loadVersions();
      onDataChanged?.();
    } catch (err) {
      error = errorMessage(err);
    } finally {
      reviseBusy = false;
    }
  }
</script>

<section class="kb-section" aria-labelledby="kb-heading">
  <header class="section-header">
    <div>
      <h2 id="kb-heading">Tata Kelola Basis Pengetahuan (Live Android)</h2>
      <p class="section-subtitle">
        Alur resmi K9: Pakar menyusun draf, uji regresi klinis (red flag 100% dan triase minimal 90%), validasi empat
        mata oleh Pakar lain, lalu Admin menerbitkan ke Android.
      </p>
    </div>
    <a class="inspect-link" href="#/kb">Buka Halaman Versi Lengkap</a>
  </header>

  <div class="summary-grid">
    <article class="summary-card active-kb">
      <span class="sum-label">Versi Aktif di Aplikasi Android</span>
      <div class="sum-value">
        {publishedVersion ? `v${publishedVersion.versi}` : '-'}
        {#if publishedVersion}
          <span class="badge green">Aktif</span>
        {/if}
      </div>
      <p class="sum-meta">
        {#if publishedVersion}
          {publishedVersion.jumlahAturan} aturan aktif &bull; Diperbarui {formatWibTimestamp(publishedVersion.updatedAt)}
        {:else}
          Belum ada versi terbit.
        {/if}
      </p>
    </article>

    <article class="summary-card">
      <span class="sum-label">Antrean Draf / Validasi</span>
      <div class="sum-value">
        {#if openVersion}
          v{openVersion.versi}
          <span class={`badge ${openVersion.status === 'VALIDATED' ? 'amber' : 'gray'}`}>
            {openVersion.status === 'VALIDATED' ? 'Siap Terbit' : 'Draf'}
          </span>
        {:else}
          Tidak ada
        {/if}
      </div>
      <p class="sum-meta">
        {#if !openVersion}
          Semua perubahan Pakar sudah dipublikasikan atau belum ada draf baru.
        {:else if openVersion.status === 'VALIDATED'}
          Sudah divalidasi oleh {openVersion.divalidasiDokter ?? 'Pakar'}. Siap Anda publikasikan.
        {:else}
          Sedang disusun oleh Ahli Pakar dan menunggu validasi empat mata.
        {/if}
      </p>
    </article>
  </div>

  {#if notice}
    <div class="toast success" role="status" aria-live="polite">
      <span>{notice}</span>
      <button type="button" class="toast-close" aria-label="Tutup notifikasi" onclick={() => (notice = null)}>
        &times;
      </button>
    </div>
  {/if}

  {#if error}
    <div class="toast danger" role="alert">
      <span>{error}</span>
      <button type="button" class="retry-link" onclick={loadVersions}>Muat ulang</button>
    </div>
  {/if}

  {#if lastRegression}
    <div class="reg-card" class:passed={lastRegression.report.passed} class:failed={!lastRegression.report.passed}>
      <div class="reg-head">
        <strong>
          Hasil Uji Regresi KB v{lastRegression.versi}: {lastRegression.report.passed ? 'LULUS' : 'GAGAL'}
        </strong>
        <span>
          Akurasi triase {lastRegression.report.triageAccuracy}% &bull; Sensitivitas red flag
          {lastRegression.report.redFlagSensitivity}%
        </span>
      </div>
    </div>
  {/if}

  {#if loading && versions.length === 0}
    <div class="spinner" role="status" aria-label="Memuat daftar versi KB"></div>
  {:else if filteredVersions.length === 0}
    <div class="empty-card">
      <h3>Versi basis pengetahuan tidak ditemukan</h3>
      <p>Tidak ada versi yang cocok dengan kata kunci pencarian Anda.</p>
    </div>
  {:else}
    <div class="cards-stack">
      {#each filteredVersions as v (v.versi)}
        <article class="version-card" class:is-live={v.status === 'PUBLISHED'}>
          <div class="card-info">
            <div class="card-title-row">
              <h3>Versi v{v.versi}</h3>
              <span
                class="status-badge"
                class:published={v.status === 'PUBLISHED'}
                class:validated={v.status === 'VALIDATED'}
                class:draft={v.status === 'DRAFT'}
                class:archived={v.status === 'ARCHIVED'}
              >
                {statusLabel(v.status)}
              </span>
              <span class="meta-chip">{v.jumlahAturan} aturan</span>
            </div>

            <p class="card-summary">
              {v.catatan || 'Basis pengetahuan skrining awal 5 gangguan pencernaan Screna.'}
            </p>

            <div class="meta-row">
              <span>
                Regresi:
                {#if v.sensitivitasRedFlag === null}
                  <strong>Belum diuji</strong>
                {:else}
                  <strong class:ok={v.ujiRegresiLulus} class:bad={!v.ujiRegresiLulus}>
                    {v.ujiRegresiLulus ? 'Lulus' : 'Gagal'}
                  </strong>
                  (Red Flag {v.sensitivitasRedFlag}%, Triase {v.akurasiTriase}%)
                {/if}
              </span>
              <span>Validator empat mata: <strong>{v.divalidasiDokter ?? 'Belum ada'}</strong></span>
              <span>Diperbarui: {formatWibTimestamp(v.updatedAt)}</span>
            </div>
          </div>

          <div class="card-actions">
            <button type="button" class="btn-outline" onclick={() => inspectVersionRules(v.versi)}>
              Tinjau Isi &amp; IF-THEN
            </button>
            <a class="btn-outline" href="#/kb/{v.versi}">Lihat Detail</a>
            {#if v.status === 'DRAFT' || v.status === 'VALIDATED'}
              <button
                type="button"
                class="btn-outline"
                disabled={busyVersion === v.versi}
                onclick={() => handleRunRegression(v)}
              >
                {busyVersion === v.versi ? 'Menguji...' : 'Uji Regresi'}
              </button>
              <button
                type="button"
                class="btn-outline warn-btn"
                disabled={busyVersion === v.versi}
                onclick={() => {
                  reviseTarget = v;
                  reviseReason = v.catatanRevisiAdmin ?? '';
                }}
              >
                Minta Revisi
              </button>
              <button
                type="button"
                class="btn-publish"
                disabled={!canPublish(v) || busyVersion === v.versi}
                title={canPublish(v)
                  ? 'Terbitkan versi ini ke aplikasi Android'
                  : 'Publikasi hanya aktif setelah uji regresi lulus dan divalidasi empat mata oleh Pakar lain.'}
                onclick={() => (publishTarget = v)}
              >
                Publikasikan ke Android
              </button>
            {/if}
          </div>
        </article>
      {/each}
    </div>
  {/if}

  {#if inspectedDetail}
    <div class="rules-preview-card">
      <div class="rules-preview-head">
        <div>
          <h3>Tinjauan Klinis KB v{inspectedDetail.meta.versi} &bull; {inspectedDetail.meta.status}</h3>
          <p class="rules-preview-sub">
            Pakar Penyusun:
            <strong>
              {inspectedDetail.kontributor.length > 0
                ? inspectedDetail.kontributor
                    .map((k) => `${k.nama}${k.spesialisasi ? ` (${k.spesialisasi})` : ''}`)
                    .join(', ')
                : inspectedDetail.meta.dibuatOleh ?? 'Seed awal'}
            </strong>
            &bull; Validator Empat Mata:
            <strong>{inspectedDetail.meta.divalidasiDokter ?? 'Belum divalidasi'}</strong>
          </p>
        </div>

        <div class="inspect-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            class="rule-chip"
            class:active={inspectTab === 'pertanyaan'}
            aria-selected={inspectTab === 'pertanyaan'}
            onclick={() => (inspectTab = 'pertanyaan')}
          >
            Pertanyaan &amp; Jalur ({inspectedDetail.symptoms.length})
          </button>
          <button
            type="button"
            role="tab"
            class="rule-chip"
            class:active={inspectTab === 'aturan'}
            aria-selected={inspectTab === 'aturan'}
            onclick={() => (inspectTab = 'aturan')}
          >
            Aturan IF-THEN ({inspectedDetail.rules.length})
          </button>
        </div>
      </div>

      {#if inspectedDetail.meta.catatanRevisiAdmin}
        <div class="revise-note-box">
          <strong>Catatan Revisi Admin sebelumnya:</strong> {inspectedDetail.meta.catatanRevisiAdmin}
        </div>
      {/if}

      {#if inspectTab === 'pertanyaan'}
        <div class="admin-cat-groups">
          {#each SCREENING_CATEGORIES as cat (cat.code)}
            {@const pw = (inspectedDetail.pathways ?? MOBILE_DEFAULT_PATHWAYS).find((p) => p.code === cat.code)}
            {@const catSymptoms =
              cat.code === 'RED_FLAG'
                ? inspectedDetail.symptoms.filter((s) => s.isRedFlag)
                : inspectedDetail.symptoms.filter(
                    (s) =>
                      !s.isRedFlag &&
                      (s.complaintCategories.includes(cat.code) ||
                        pw?.steps?.some((st) => st.symptomCode === s.code))
                  )}
            <div class="admin-cat-block" class:rf={cat.code === 'RED_FLAG'}>
              <div class="admin-cat-head">
                <strong>{cat.shortName}</strong>
                <span>{catSymptoms.length} pertanyaan &bull; {cat.methodBadge}</span>
              </div>
              <div class="admin-q-grid">
                {#each catSymptoms as s (s.code)}
                  {@const step = pw?.steps?.find((st) => st.symptomCode === s.code)}
                  <div class="admin-q-card">
                    <div class="ifthen-top">
                      <span class="ifthen-code">{s.code}</span>
                      <span class="ifthen-type">{s.isRedFlag ? 'YES_NO (Red Flag)' : s.answerType ?? 'YES_NO'}</span>
                      {#if step?.showIf}
                        <span class="ifthen-cf">Gerbang: {step.showIf.symptomCode} &gt;= {step.showIf.minCf}</span>
                      {/if}
                    </div>
                    <strong class="admin-q-label">{s.label}</strong>
                    <p class="admin-q-text">{s.questionsByPathway?.[cat.code] ?? s.question}</p>
                    {#if s.options && s.options.length > 0}
                      <div class="admin-opt-pills">
                        {#each s.options as o (o.id)}
                          <span class="opt-pill">{o.label} (CF {o.cfUser})</span>
                        {/each}
                      </div>
                    {/if}
                  </div>
                {/each}
              </div>
            </div>
          {/each}
        </div>
      {:else}
        <div class="rule-filter-row">
          {#each ['ALL', 'RED_FLAG', 'DIAGNOSIS', 'TRIAGE', 'DEFAULT'] as t (t)}
            <button
              type="button"
              class="rule-chip"
              class:active={ruleFilter === t}
              onclick={() => (ruleFilter = t as typeof ruleFilter)}
            >
              {t === 'ALL' ? `Semua (${inspectedDetail.rules.length})` : t}
            </button>
          {/each}
        </div>

        <div class="ifthen-grid">
          {#each filteredRules as r (r.code)}
            <div class="ifthen-item" class:rf={r.type === 'RED_FLAG'}>
              <div class="ifthen-top">
                <span class="ifthen-code">{r.code}</span>
                <span class="ifthen-type">{r.type} &bull; P{r.priority}</span>
                {#if r.cfPakar !== undefined && r.cfPakar !== null}
                  <span class="ifthen-cf">CF {r.cfPakar}</span>
                {/if}
              </div>
              <div class="ifthen-line">
                <span class="tag-if">IF</span>
                <code>{formatExpression(r.premises)}</code>
              </div>
              <div class="ifthen-line">
                <span class="tag-then">THEN</span>
                <strong>{r.conclusion}</strong>
                <span class="ifthen-label">{r.conclusionLabel}</span>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</section>

{#if reviseTarget}
  <div
    class="modal-overlay"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget && !reviseBusy) reviseTarget = null;
    }}
  >
    <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="revise-modal-title">
      <form class="revise-form" onsubmit={confirmRevise}>
        <div class="modal-head">
          <h3 id="revise-modal-title">Minta Revisi KB v{reviseTarget.versi}</h3>
          <button
            type="button"
            class="modal-x"
            aria-label="Tutup dialog"
            disabled={reviseBusy}
            onclick={() => (reviseTarget = null)}
          >
            &times;
          </button>
        </div>

        <p class="modal-desc">
          Versi v{reviseTarget.versi} akan dikembalikan ke status <strong>DRAFT</strong> agar Ahli Pakar dapat memperbaiki
          pertanyaan, tipe jawaban, atau aturan IF-THEN sebelum divalidasi ulang.
        </p>

        <textarea
          rows="3"
          class="revise-textarea"
          placeholder="Tuliskan catatan pemeriksaan Admin (mis. perjelas bahasa awam pada pertanyaan G24)..."
          bind:value={reviseReason}
          disabled={reviseBusy}
        ></textarea>

        <div class="modal-actions">
          <button type="button" class="btn-cancel" disabled={reviseBusy} onclick={() => (reviseTarget = null)}>
            Batal
          </button>
          <button type="submit" class="btn-publish" disabled={reviseBusy}>
            {reviseBusy ? 'Mengirim...' : 'Kembalikan ke Pakar'}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}

{#if publishTarget}
  <div
    class="modal-overlay"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget && !publishBusy) publishTarget = null;
    }}
  >
    <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="publish-modal-title">
      <div class="modal-head">
        <h3 id="publish-modal-title">Konfirmasi Publikasi KB v{publishTarget.versi}</h3>
        <button
          type="button"
          class="modal-x"
          aria-label="Tutup dialog"
          disabled={publishBusy}
          onclick={() => (publishTarget = null)}
        >
          &times;
        </button>
      </div>

      <p class="modal-desc">
        Terbitkan <strong>Basis Pengetahuan v{publishTarget.versi}</strong> ({publishTarget.jumlahAturan} aturan aktif)?
        Versi sebelumnya akan diarsipkan otomatis, endpoint <code>/kb/version.json</code> dan
        <code>/kb/knowledge_base.json</code> akan langsung menyalurkan versi ini ke aplikasi Android pasien, dan aktivitas
        dicatat ke Log Audit.
      </p>

      <div class="modal-actions">
        <button type="button" class="btn-cancel" disabled={publishBusy} onclick={() => (publishTarget = null)}>
          Batal
        </button>
        <button type="button" class="btn-publish" disabled={publishBusy} onclick={confirmPublish}>
          {publishBusy ? 'Menerbitkan...' : 'Ya, Publikasikan'}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .kb-section {
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .section-header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .section-header h2 {
    margin: 0 0 0.2rem;
    font-size: 1.2rem;
    font-weight: 800;
    color: var(--screna-text);
    letter-spacing: -0.025em;
  }

  .section-subtitle {
    margin: 0;
    font-size: 0.86rem;
    color: var(--screna-text-secondary);
    max-width: 72ch;
  }

  .inspect-link {
    display: inline-flex;
    align-items: center;
    padding: 0.5rem 1rem;
    border-radius: 999px;
    border: 1px solid var(--screna-accent-border);
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    font-size: 0.84rem;
    font-weight: 700;
    text-decoration: none;
  }

  .summary-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  .summary-card {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 20px;
    padding: 1.2rem 1.3rem;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    box-shadow: var(--screna-shadow-sm);
  }

  .summary-card.active-kb {
    border-color: var(--screna-accent-border);
    background: linear-gradient(180deg, var(--screna-accent-soft) 0%, var(--screna-surface) 100%);
  }

  .sum-label {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
  }

  .sum-value {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    font-size: 1.55rem;
    font-weight: 800;
    color: var(--screna-text);
    letter-spacing: -0.02em;
  }

  .sum-meta {
    margin: 0;
    font-size: 0.82rem;
    color: var(--screna-text-secondary);
  }

  .toast {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.82rem 1.05rem;
    border-radius: 14px;
    font-size: 0.86rem;
    font-weight: 600;
  }

  .toast.success {
    background: var(--t3-latar);
    border: 1px solid var(--t3-garis);
    color: var(--t3-teks);
  }

  .toast.danger {
    background: var(--t1-latar);
    border: 1px solid var(--t1-garis);
    color: var(--t1-teks);
  }

  .toast-close {
    border: none;
    background: none;
    color: inherit;
    font-size: 1.25rem;
    cursor: pointer;
  }

  .retry-link {
    border: 1px solid currentColor;
    background: var(--screna-surface);
    color: inherit;
    border-radius: 999px;
    padding: 0.32rem 0.8rem;
    font: 600 0.8rem var(--screna-font);
    cursor: pointer;
  }

  .reg-card {
    padding: 0.9rem 1.15rem;
    border-radius: 16px;
    font-size: 0.86rem;
  }

  .reg-card.passed {
    background: var(--t3-latar);
    border: 1px solid var(--t3-garis);
    color: var(--t3-teks);
  }

  .reg-card.failed {
    background: var(--t1-latar);
    border: 1px solid var(--t1-garis);
    color: var(--t1-teks);
  }

  .reg-head {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .cards-stack {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .version-card {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 20px;
    padding: 1.2rem 1.35rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem 1.5rem;
    flex-wrap: wrap;
    box-shadow: var(--screna-shadow-sm);
  }

  .version-card.is-live {
    border-color: var(--screna-accent-border);
  }

  .card-info {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    flex: 1;
    min-width: 260px;
  }

  .card-title-row {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    flex-wrap: wrap;
  }

  .card-title-row h3 {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 800;
  }

  .status-badge {
    display: inline-flex;
    align-items: center;
    padding: 0.2rem 0.65rem;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 700;
  }

  .status-badge.published {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .status-badge.validated {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .status-badge.draft {
    background: var(--t2-latar);
    color: var(--t2-teks);
  }

  .status-badge.archived {
    background: var(--screna-surface-2);
    color: var(--screna-text-secondary);
  }

  .meta-chip {
    font-family: var(--font-mono);
    font-size: 0.76rem;
    font-weight: 600;
    padding: 0.16rem 0.55rem;
    border-radius: 999px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    color: var(--screna-text-secondary);
  }

  .card-summary {
    margin: 0;
    font-size: 0.87rem;
    color: var(--screna-text-secondary);
    max-width: none;
  }

  .meta-row {
    display: flex;
    gap: 0.4rem 1.25rem;
    flex-wrap: wrap;
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
  }

  .meta-row strong.ok {
    color: var(--t3-teks);
  }

  .meta-row strong.bad {
    color: var(--t1-teks);
  }

  .card-actions {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    flex-wrap: wrap;
  }

  .btn-outline {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 38px;
    padding: 0.45rem 0.95rem;
    border-radius: 999px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
    font: 600 0.82rem/1 var(--screna-font);
    text-decoration: none;
    cursor: pointer;
  }

  .btn-outline:hover:not(:disabled) {
    border-color: var(--screna-primary);
    color: var(--screna-primary);
  }

  .btn-publish {
    min-height: 38px;
    padding: 0.45rem 1.05rem;
    border-radius: 999px;
    border: none;
    background: var(--screna-primary-gradient);
    color: #ffffff;
    font: 700 0.82rem/1 var(--screna-font);
    cursor: pointer;
  }

  .btn-publish:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .empty-card {
    background: var(--screna-surface);
    border: 1px dashed var(--screna-border);
    border-radius: 20px;
    padding: 2.25rem 1.5rem;
    text-align: center;
  }

  .modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.45);
    backdrop-filter: blur(8px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1.25rem;
    z-index: 65;
  }

  .modal-box {
    width: 100%;
    max-width: 460px;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 22px;
    padding: 1.5rem;
    box-shadow: 0 24px 56px rgba(15, 23, 42, 0.25);
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .modal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .modal-head h3 {
    margin: 0;
    font-size: 1.08rem;
  }

  .modal-x {
    border: none;
    background: none;
    color: var(--screna-text-secondary);
    font-size: 1.4rem;
    cursor: pointer;
  }

  .modal-desc {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--screna-text-secondary);
  }

  .modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.65rem;
  }

  .btn-cancel {
    padding: 0.55rem 1.05rem;
    border-radius: 999px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
    font: 600 0.84rem var(--screna-font);
    cursor: pointer;
  }

  .rules-preview-card {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 20px;
    padding: 1.25rem 1.35rem;
    display: flex;
    flex-direction: column;
    gap: 1rem;
    box-shadow: var(--screna-shadow-sm);
  }

  .rules-preview-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 0.85rem;
    flex-wrap: wrap;
  }

  .rules-preview-head h3 {
    margin: 0 0 0.2rem;
    font-size: 1rem;
    font-weight: 800;
  }

  .rules-preview-sub {
    margin: 0;
    font-size: 0.81rem;
    color: var(--screna-text-secondary);
  }

  .rule-filter-row {
    display: flex;
    gap: 0.35rem;
    flex-wrap: wrap;
  }

  .rule-chip {
    border: 1px solid var(--screna-border);
    background: var(--screna-surface-2);
    color: var(--screna-text-secondary);
    border-radius: 999px;
    padding: 0.3rem 0.7rem;
    font: 600 0.75rem var(--screna-font);
    cursor: pointer;
  }

  .rule-chip.active {
    background: var(--screna-primary-gradient);
    border-color: transparent;
    color: #ffffff;
  }

  .ifthen-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 0.7rem;
  }

  .ifthen-item {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 14px;
    padding: 0.8rem 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .ifthen-item.rf {
    border-color: var(--t1-garis);
  }

  .ifthen-top {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
  }

  .ifthen-code {
    font-family: var(--font-mono);
    font-size: 0.76rem;
    font-weight: 800;
    padding: 0.14rem 0.5rem;
    border-radius: 999px;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
  }

  .ifthen-type {
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
  }

  .ifthen-cf {
    font-size: 0.71rem;
    font-weight: 700;
    padding: 0.12rem 0.48rem;
    border-radius: 999px;
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .ifthen-line {
    display: flex;
    align-items: baseline;
    gap: 0.45rem;
    flex-wrap: wrap;
    font-size: 0.81rem;
  }

  .ifthen-line code {
    font-family: var(--font-mono);
    font-weight: 700;
    color: var(--screna-text);
  }

  .ifthen-label {
    color: var(--screna-text-secondary);
    font-size: 0.78rem;
  }

  .tag-if,
  .tag-then {
    font-family: var(--font-mono);
    font-size: 0.68rem;
    font-weight: 800;
    padding: 0.12rem 0.4rem;
    border-radius: 6px;
  }

  .tag-if {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .tag-then {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .inspect-tabs {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }

  .warn-btn {
    border-color: var(--t2-garis);
    color: var(--t2-teks);
  }

  .revise-note-box {
    background: var(--t2-latar);
    border: 1px solid var(--t2-garis);
    color: var(--t2-teks);
    border-radius: 12px;
    padding: 0.65rem 0.9rem;
    font-size: 0.81rem;
  }

  .admin-cat-groups {
    display: flex;
    flex-direction: column;
    gap: 0.95rem;
  }

  .admin-cat-block {
    border: 1px solid var(--screna-border);
    border-radius: 16px;
    padding: 0.9rem 1rem;
    background: var(--screna-surface-2);
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  .admin-cat-block.rf {
    border-color: var(--t1-garis);
  }

  .admin-cat-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
    font-size: 0.84rem;
  }

  .admin-cat-head span {
    font-size: 0.75rem;
    color: var(--screna-text-secondary);
  }

  .admin-q-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 0.6rem;
  }

  .admin-q-card {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 12px;
    padding: 0.72rem 0.82rem;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .admin-q-label {
    font-size: 0.82rem;
    line-height: 1.3;
  }

  .admin-q-text {
    margin: 0;
    font-size: 0.78rem;
    line-height: 1.4;
    color: var(--screna-text-secondary);
  }

  .admin-opt-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    margin-top: 0.2rem;
  }

  .opt-pill {
    font-size: 0.69rem;
    font-weight: 600;
    padding: 0.12rem 0.45rem;
    border-radius: 999px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    color: var(--screna-text-secondary);
  }

  .revise-form {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .revise-textarea {
    width: 100%;
    border-radius: 12px;
    padding: 0.65rem 0.8rem;
    font: 500 0.85rem/1.45 var(--screna-font);
  }

  @media (max-width: 720px) {
    .summary-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
