<script lang="ts">
  import { onMount } from 'svelte';
  import type { KbVersionDetail, KbVersionMeta } from '../../../shared/api';
  import type { RegressionReport, RuleType } from '../../../shared/types';
  import {
    ANSWER_TYPE_HUMAN,
    PATHWAY_HUMAN_META,
    RULE_TYPE_HUMAN,
    buildHumanLookup,
    cleanTechnicalCodes,
    formatConclusionHuman,
    formatGateSentence,
    formatRuleSentence,
    formatTriageRangeHuman,
    hydrateEffectiveKb,
    resolveAnswerTypeCode,
  } from '../../../shared/clinicalLabels';
  import { api, errorMessage } from '../../lib/api';
  import { formatWibTimestamp } from '../../lib/adminOverview';

  interface Props {
    searchQuery?: string;
    onDataChanged?: () => void;
  }

  let { searchQuery = '', onDataChanged }: Props = $props();

  let versions = $state<KbVersionMeta[]>([]);
  let publishedDetail = $state<KbVersionDetail | null>(null);
  let inspectedDetail = $state<KbVersionDetail | null>(null);
  let inspectLoading = $state(false);
  let inspectPanelEl = $state<HTMLElement | null>(null);
  let inspectTab = $state<'ringkasan' | 'pertanyaan' | 'logika' | 'edukasi'>('ringkasan');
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

  const PATHWAY_KEYS = ['RED_FLAG', 'CHEST_EPIGASTRIC', 'DIARRHEA', 'CONSTIPATION', 'ABDOMINAL_PAIN'] as const;

  const publishedVersion = $derived(versions.find((v) => v.status === 'PUBLISHED') ?? null);
  const openVersion = $derived(versions.find((v) => v.status === 'VALIDATED') ?? versions.find((v) => v.status === 'DRAFT') ?? null);

  const filteredVersions = $derived.by(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return versions;
    return versions.filter((v) => {
      const text = `versi ${v.versi} ${statusLabel(v.status)} ${v.catatan ?? ''} ${v.divalidasiDokter ?? ''}`.toLowerCase();
      return text.includes(q);
    });
  });

  const hydratedInspected = $derived(inspectedDetail ? hydrateEffectiveKb(inspectedDetail).kb : null);
  const hydratedPublished = $derived(publishedDetail ? hydrateEffectiveKb(publishedDetail).kb : null);

  const humanLookup = $derived(
    hydratedInspected
      ? buildHumanLookup(
          hydratedInspected.symptoms,
          hydratedInspected.diseases,
          hydratedInspected.triageLevels,
          hydratedInspected.contextFacts ?? []
        )
      : null
  );

  const diffSummary = $derived.by(() => {
    if (!hydratedInspected || !hydratedPublished || hydratedInspected.version === hydratedPublished.version) {
      return null;
    }
    const baseSym = new Map(hydratedPublished.symptoms.map((s) => [s.code, s]));
    const newSym = hydratedInspected.symptoms.filter((s) => !baseSym.has(s.code));
    const editedSym = hydratedInspected.symptoms.filter((s) => {
      const prev = baseSym.get(s.code);
      if (!prev) return false;
      return prev.question !== s.question || prev.label !== s.label || prev.answerType !== s.answerType;
    });
    const removedSym = hydratedPublished.symptoms.filter(
      (s) => !hydratedInspected.symptoms.some((x) => x.code === s.code)
    );

    const baseRules = new Map(hydratedPublished.rules.map((r) => [r.code, r]));
    const newRules = hydratedInspected.rules.filter((r) => !baseRules.has(r.code));
    const editedRules = hydratedInspected.rules.filter((r) => {
      const prev = baseRules.get(r.code);
      if (!prev) return false;
      return (
        prev.expression !== r.expression ||
        prev.conclusion !== r.conclusion ||
        (prev.cfPakar ?? null) !== (r.cfPakar ?? null)
      );
    });

    const baseDiseases = new Map(hydratedPublished.diseases.map((d) => [d.code, d]));
    const editedDiseases = hydratedInspected.diseases.filter((d) => {
      const prev = baseDiseases.get(d.code);
      if (!prev) return true;
      return (
        prev.overview !== d.overview ||
        prev.shortDescription !== d.shortDescription ||
        JSON.stringify(prev.educationDo) !== JSON.stringify(d.educationDo) ||
        JSON.stringify(prev.educationAvoid) !== JSON.stringify(d.educationAvoid)
      );
    });

    const baseGuides = new Map((hydratedPublished.educationGuides ?? []).map((g) => [g.code, g]));
    const newGuides = (hydratedInspected.educationGuides ?? []).filter((g) => !baseGuides.has(g.code));
    const editedGuides = (hydratedInspected.educationGuides ?? []).filter((g) => {
      const prev = baseGuides.get(g.code);
      if (!prev) return false;
      return prev.title !== g.title || prev.shortDescription !== g.shortDescription || JSON.stringify(prev.sections) !== JSON.stringify(g.sections);
    });

    const basePathways = new Map((hydratedPublished.pathways ?? []).map((p) => [p.code, p]));
    const editedPathways = (hydratedInspected.pathways ?? []).filter((p) => {
      const prev = basePathways.get(p.code);
      if (!prev) return true;
      return JSON.stringify(prev.steps) !== JSON.stringify(p.steps) || JSON.stringify(prev.durationChips) !== JSON.stringify(p.durationChips) || JSON.stringify(prev.riskItemCodes) !== JSON.stringify(p.riskItemCodes);
    });

    const baseTriage = new Map(hydratedPublished.triageLevels.map((t) => [t.code, t]));
    const editedTriage = hydratedInspected.triageLevels.filter((t) => {
      const prev = baseTriage.get(t.code);
      if (!prev) return true;
      return prev.name !== t.name || prev.timeframe !== t.timeframe || prev.recommendation !== t.recommendation || JSON.stringify(prev.dontList) !== JSON.stringify(t.dontList);
    });

    const baseContext = new Map((hydratedPublished.contextFacts ?? []).map((f) => [f.code, f]));
    const newContextFacts = (hydratedInspected.contextFacts ?? []).filter((f) => !baseContext.has(f.code));
    const editedContextFacts = (hydratedInspected.contextFacts ?? []).filter((f) => {
      const prev = baseContext.get(f.code);
      if (!prev) return false;
      return (
        prev.label !== f.label ||
        (prev.description ?? '') !== (f.description ?? '') ||
        JSON.stringify(prev.quickChips ?? []) !== JSON.stringify(f.quickChips ?? [])
      );
    });

    const totalChanges =
      newSym.length +
      editedSym.length +
      removedSym.length +
      newRules.length +
      editedRules.length +
      editedDiseases.length +
      newGuides.length +
      editedGuides.length +
      editedPathways.length +
      editedTriage.length +
      newContextFacts.length +
      editedContextFacts.length;

    return {
      newSym,
      editedSym,
      removedSym,
      newRules,
      editedRules,
      editedDiseases,
      newGuides,
      editedGuides,
      editedPathways,
      editedTriage,
      newContextFacts,
      editedContextFacts,
      totalChanges,
    };
  });

  const filteredRules = $derived.by(() => {
    const rules = hydratedInspected?.rules ?? [];
    const lookup = humanLookup;
    const q = searchQuery.trim().toLowerCase();
    return rules.filter((r) => {
      if (ruleFilter !== 'ALL' && r.type !== ruleFilter) return false;
      if (!q || !lookup) return true;
      const sentence = `${formatRuleSentence(r.premises, lookup)} ${formatConclusionHuman(r, lookup)} ${RULE_TYPE_HUMAN[r.type].title}`.toLowerCase();
      return sentence.includes(q);
    });
  });

  const filteredGuides = $derived.by(() => {
    const list = hydratedInspected?.educationGuides ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((g) => `${g.title} ${g.badgeLabel} ${g.shortDescription}`.toLowerCase().includes(q));
  });

  function statusLabel(status: KbVersionMeta['status']): string {
    switch (status) {
      case 'PUBLISHED':
        return 'Aktif di Aplikasi';
      case 'VALIDATED':
        return 'Siap Diterbitkan';
      case 'DRAFT':
        return 'Draf Dokter';
      default:
        return 'Arsip';
    }
  }

  async function inspectVersion(versi: number, shouldScroll = true) {
    inspectLoading = true;
    try {
      inspectedDetail = await api.get<KbVersionDetail>(`/api/kb-admin/versions/${versi}`);
      if (shouldScroll) {
        setTimeout(() => {
          inspectPanelEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 50);
      }
    } catch (err) {
      error = errorMessage(err);
    } finally {
      inspectLoading = false;
    }
  }

  async function loadVersions() {
    loading = true;
    error = null;
    try {
      versions = await api.get<KbVersionMeta[]>('/api/kb-admin/versions');
      const liveMeta = versions.find((v) => v.status === 'PUBLISHED');
      if (liveMeta) {
        publishedDetail = await api.get<KbVersionDetail>(`/api/kb-admin/versions/${liveMeta.versi}`);
      }
      const target =
        versions.find((v) => v.versi === inspectedDetail?.meta.versi) ??
        versions.find((v) => v.status === 'VALIDATED') ??
        versions.find((v) => v.status === 'DRAFT') ??
        liveMeta ??
        versions[0];
      if (target) {
        if (publishedDetail && target.versi === publishedDetail.meta.versi) {
          inspectedDetail = publishedDetail;
        } else {
          await inspectVersion(target.versi, false);
        }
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
        notice = `Uji keamanan versi ${v.versi} lulus. Deteksi tanda bahaya ${report.redFlagSensitivity}%, ketepatan penanganan ${report.triageAccuracy}%.`;
      } else {
        error = `Uji keamanan versi ${v.versi} belum lulus. Publikasi ditahan sampai dokter memperbaiki draf.`;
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
      notice = `Pembaruan versi ${target.versi} berhasil diterbitkan dan langsung disalurkan ke aplikasi Android pasien.`;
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
      error = 'Tuliskan catatan revisi minimal 5 karakter agar dokter tahu bagian yang perlu diperbaiki.';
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
      notice = `Versi ${target.versi} dikembalikan ke dokter dengan catatan revisi Anda.`;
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
      <h2 id="kb-heading">Persetujuan Konten &amp; Rilis Aplikasi</h2>
      <p class="section-subtitle">
        Tinjau setiap masukan dokter pada pertanyaan skrining, logika penentuan, dan panduan edukasi. Versi baru dapat
        diterbitkan ke aplikasi Android setelah lulus uji keamanan dan validasi silang dua dokter.
      </p>
    </div>
  </header>

  <div class="summary-grid">
    <article class="glass-card summary-card">
      <span class="sum-label">Versi Aktif di Aplikasi Android</span>
      <div class="sum-value">
        {publishedVersion ? `Versi ${publishedVersion.versi}` : '-'}
        {#if publishedVersion}
          <span class="soft-pill ok">Aktif</span>
        {/if}
      </div>
      <p class="sum-meta">
        {#if hydratedPublished}
          {hydratedPublished.symptoms.length} pertanyaan · {hydratedPublished.diseases.length} profil penyakit ·
          {hydratedPublished.educationGuides?.length ?? 0} panduan edukasi
        {:else if publishedVersion}
          Diperbarui {formatWibTimestamp(publishedVersion.updatedAt)}
        {:else}
          Belum ada versi aktif.
        {/if}
      </p>
    </article>

    <article class="glass-card summary-card">
      <span class="sum-label">Antrean Masukan Dokter</span>
      <div class="sum-value">
        {#if openVersion}
          Versi {openVersion.versi}
          <span class={`soft-pill ${openVersion.status === 'VALIDATED' ? 'accent' : 'warn'}`}>
            {openVersion.status === 'VALIDATED' ? 'Siap Terbit' : 'Sedang Disusun'}
          </span>
        {:else}
          Tidak ada antrean
        {/if}
      </div>
      <p class="sum-meta">
        {#if !openVersion}
          Semua pembaruan dokter sudah diterbitkan ke aplikasi pasien.
        {:else if openVersion.status === 'VALIDATED'}
          Divalidasi silang oleh {openVersion.divalidasiDokter ?? 'dokter pakar lain'}. Menunggu persetujuan Admin.
        {:else}
          Menunggu dokter menyelesaikan draf dan validasi silang rekan sejawat.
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
    <div class="reg-box" class:ok={lastRegression.report.passed} class:bad={!lastRegression.report.passed}>
      <strong>
        Hasil Uji Keamanan Versi {lastRegression.versi}: {lastRegression.report.passed ? 'LULUS' : 'PERLU PERBAIKAN'}
      </strong>
      <span>
        Deteksi tanda bahaya {lastRegression.report.redFlagSensitivity}% · Ketepatan penanganan {lastRegression.report.triageAccuracy}%
      </span>
    </div>
  {/if}

  {#if loading && versions.length === 0}
    <div class="glass-card empty-card">Memuat riwayat versi dan konten skrining...</div>
  {:else if filteredVersions.length === 0}
    <div class="glass-card empty-card">Tidak ada versi yang cocok dengan pencarian Anda.</div>
  {:else}
    <div class="cards-stack">
      {#each filteredVersions as v (v.versi)}
        <article class="glass-card version-card" class:selected={inspectedDetail?.meta.versi === v.versi}>
          <div class="card-info">
            <div class="card-title-row">
              <h3>Versi {v.versi}</h3>
              <span
                class="soft-pill"
                class:ok={v.status === 'PUBLISHED'}
                class:accent={v.status === 'VALIDATED'}
                class:warn={v.status === 'DRAFT'}
                class:neutral={v.status === 'ARCHIVED'}
              >
                {statusLabel(v.status)}
              </span>
              <span class="meta-chip">{v.jumlahAturan} aturan aktif</span>
            </div>

            <p class="card-summary">
              {cleanTechnicalCodes(v.catatan || 'Pembaruan konten skrining awal dan edukasi pencernaan Screna.')}
            </p>

            <div class="meta-row">
              <span>
                Uji keamanan:
                {#if v.sensitivitasRedFlag === null}
                  <strong>Belum dijalankan</strong>
                {:else}
                  <strong class:ok-txt={v.ujiRegresiLulus} class:bad-txt={!v.ujiRegresiLulus}>
                    {v.ujiRegresiLulus ? 'Lulus' : 'Belum lulus'}
                  </strong>
                  (Bahaya {v.sensitivitasRedFlag}%, Ketepatan {v.akurasiTriase}%)
                {/if}
              </span>
              <span>Validasi silang: <strong>{v.divalidasiDokter ?? 'Belum ada'}</strong></span>
              <span>Diperbarui: {formatWibTimestamp(v.updatedAt)}</span>
            </div>
          </div>

          <div class="card-actions">
            <button type="button" class="btn-glass" onclick={() => inspectVersion(v.versi)}>
              Tinjau Isi
            </button>
            {#if v.status === 'DRAFT' || v.status === 'VALIDATED'}
              <button
                type="button"
                class="btn-glass"
                disabled={busyVersion === v.versi}
                onclick={() => handleRunRegression(v)}
              >
                {busyVersion === v.versi ? 'Menguji...' : 'Uji Keamanan'}
              </button>
              <button
                type="button"
                class="btn-glass warn"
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
                class="btn-primary"
                disabled={!canPublish(v) || busyVersion === v.versi}
                title={canPublish(v)
                  ? 'Setujui dan terbitkan pembaruan ini ke aplikasi Android pasien'
                  : 'Menunggu uji keamanan lulus dan validasi silang dua dokter'}
                onclick={() => (publishTarget = v)}
              >
                Setujui &amp; Terbitkan
              </button>
            {/if}
          </div>
        </article>
      {/each}
    </div>
  {/if}

  <!-- Panel Tinjauan Mendalam 4 Tab -->
  {#if inspectLoading}
    <div class="glass-card empty-card">Memuat detail versi yang dipilih...</div>
  {/if}
  {#if inspectedDetail && hydratedInspected && humanLookup}
    <article class="glass-card inspect-panel" bind:this={inspectPanelEl}>
      <div class="inspect-head">
        <div>
          <h3>Tinjauan Lengkap Versi {inspectedDetail.meta.versi}</h3>
          <p class="inspect-sub">
            Penyusun:
            <strong>
              {inspectedDetail.kontributor.length > 0
                ? inspectedDetail.kontributor
                    .map((k) => `${k.nama}${k.spesialisasi ? ` (${k.spesialisasi})` : ''}`)
                    .join(', ')
                : inspectedDetail.meta.dibuatOleh ?? 'Paket bawaan Screna'}
            </strong>
            · Validator silang:
            <strong>{inspectedDetail.meta.divalidasiDokter ?? 'Belum divalidasi'}</strong>
          </p>
        </div>

        {#if inspectedDetail.meta.status === 'DRAFT' || inspectedDetail.meta.status === 'VALIDATED'}
          <div class="card-actions">
            <button
              type="button"
              class="btn-glass"
              disabled={busyVersion === inspectedDetail.meta.versi}
              onclick={() => inspectedDetail && handleRunRegression(inspectedDetail.meta)}
            >
              {busyVersion === inspectedDetail.meta.versi ? 'Menguji...' : 'Uji Keamanan'}
            </button>
            <button
              type="button"
              class="btn-glass warn"
              disabled={busyVersion === inspectedDetail.meta.versi}
              onclick={() => {
                if (!inspectedDetail) return;
                reviseTarget = inspectedDetail.meta;
                reviseReason = inspectedDetail.meta.catatanRevisiAdmin ?? '';
              }}
            >
              Minta Revisi
            </button>
            <button
              type="button"
              class="btn-primary"
              disabled={!canPublish(inspectedDetail.meta) || busyVersion === inspectedDetail.meta.versi}
              onclick={() => {
                if (inspectedDetail) publishTarget = inspectedDetail.meta;
              }}
            >
              Setujui &amp; Terbitkan
            </button>
          </div>
        {/if}

        <div class="inspect-tabs" role="tablist" aria-label="Bagian tinjauan konten">
          <button
            type="button"
            role="tab"
            class="tab-pill"
            class:active={inspectTab === 'ringkasan'}
            aria-selected={inspectTab === 'ringkasan'}
            onclick={() => (inspectTab = 'ringkasan')}
          >
            Ringkasan Perubahan
          </button>
          <button
            type="button"
            role="tab"
            class="tab-pill"
            class:active={inspectTab === 'pertanyaan'}
            aria-selected={inspectTab === 'pertanyaan'}
            onclick={() => (inspectTab = 'pertanyaan')}
          >
            Pertanyaan &amp; Alur ({hydratedInspected.symptoms.length})
          </button>
          <button
            type="button"
            role="tab"
            class="tab-pill"
            class:active={inspectTab === 'logika'}
            aria-selected={inspectTab === 'logika'}
            onclick={() => (inspectTab = 'logika')}
          >
            Logika Penentuan ({hydratedInspected.rules.length})
          </button>
          <button
            type="button"
            role="tab"
            class="tab-pill"
            class:active={inspectTab === 'edukasi'}
            aria-selected={inspectTab === 'edukasi'}
            onclick={() => (inspectTab = 'edukasi')}
          >
            Edukasi &amp; Penyakit ({hydratedInspected.diseases.length + (hydratedInspected.educationGuides?.length ?? 0)})
          </button>
        </div>
      </div>

      {#if inspectedDetail.meta.catatanRevisiAdmin}
        <div class="note-box">
          <strong>Catatan revisi Admin sebelumnya:</strong> {inspectedDetail.meta.catatanRevisiAdmin}
        </div>
      {/if}

      {#if inspectTab === 'ringkasan'}
        {#if !diffSummary}
          <div class="overview-tiles">
            <div class="ov-tile">
              <span>Pertanyaan Skrining</span>
              <strong>{hydratedInspected.symptoms.length}</strong>
              <small>{hydratedInspected.symptoms.filter((s) => s.isRedFlag).length} tanda bahaya darurat</small>
            </div>
            <div class="ov-tile">
              <span>Logika Penentuan</span>
              <strong>{hydratedInspected.rules.length}</strong>
              <small>Prioritas tanda bahaya tetap mutlak</small>
            </div>
            <div class="ov-tile">
              <span>Profil Penyakit</span>
              <strong>{hydratedInspected.diseases.length}</strong>
              <small>Lengkap edukasi &amp; mitos vs fakta</small>
            </div>
            <div class="ov-tile">
              <span>Panduan Edukasi</span>
              <strong>{hydratedInspected.educationGuides?.length ?? 0}</strong>
              <small>Siap disinkronkan ke aplikasi pasien</small>
            </div>
          </div>
          <p class="plain-note">
            Ini adalah versi yang sedang aktif di aplikasi Android pasien. Pilih versi draf atau arsip lain di atas
            untuk melihat perbandingan perubahannya terhadap versi aktif ini.
          </p>
        {:else if diffSummary.totalChanges === 0}
          <p class="plain-note">
            Belum ada perbedaan isi antara versi {hydratedInspected.version} dan versi aktif {hydratedPublished?.version}.
          </p>
        {:else}
          <div class="diff-grid">
            {#if diffSummary.newContextFacts.length > 0 || diffSummary.editedContextFacts.length > 0}
              <div class="diff-card">
                <h4>Syarat &amp; Faktor Klinis Baru</h4>
                <p>{diffSummary.newContextFacts.length} baru · {diffSummary.editedContextFacts.length} diubah</p>
                {#each [...diffSummary.newContextFacts, ...diffSummary.editedContextFacts] as cf (cf.code)}
                  <div class="diff-item">
                    <strong>{cleanTechnicalCodes(cf.label)}</strong>
                    <span>{cf.description ? cleanTechnicalCodes(cf.description) : 'Faktor konteks klinis untuk penentuan logika'}</span>
                  </div>
                {/each}
              </div>
            {/if}
            <div class="diff-card">
              <h4>Pertanyaan Skrining</h4>
              <p>{diffSummary.newSym.length} baru · {diffSummary.editedSym.length} diubah · {diffSummary.removedSym.length} dihapus</p>
              {#each [...diffSummary.newSym, ...diffSummary.editedSym] as s (s.code)}
                <div class="diff-item">
                  <strong>{s.label}</strong>
                  <span>{s.question}</span>
                </div>
              {/each}
            </div>
            <div class="diff-card">
              <h4>Logika Penentuan</h4>
              <p>{diffSummary.newRules.length} baru · {diffSummary.editedRules.length} diubah</p>
              {#each [...diffSummary.newRules, ...diffSummary.editedRules] as r (r.code)}
                <div class="diff-item">
                  <strong>{formatConclusionHuman(r, humanLookup)}</strong>
                  <span>Bila {formatRuleSentence(r.premises, humanLookup)}</span>
                </div>
              {/each}
            </div>
            <div class="diff-card">
              <h4>Penyakit &amp; Panduan Edukasi</h4>
              <p>{diffSummary.editedDiseases.length} penyakit · {diffSummary.newGuides.length} panduan baru · {diffSummary.editedGuides.length} panduan diubah</p>
              {#each diffSummary.editedDiseases as d (d.code)}
                <div class="diff-item">
                  <strong>Profil: {cleanTechnicalCodes(d.name)}</strong>
                  <span>{cleanTechnicalCodes(d.shortDescription)}</span>
                </div>
              {/each}
              {#each [...diffSummary.newGuides, ...diffSummary.editedGuides] as g (g.code)}
                <div class="diff-item">
                  <strong>Panduan: {g.title}</strong>
                  <span>{g.badgeLabel} · {g.readMinutes} menit baca</span>
                </div>
              {/each}
              {#each diffSummary.editedPathways as pw (pw.code)}
                <div class="diff-item">
                  <strong>Alur: {PATHWAY_HUMAN_META[pw.code as keyof typeof PATHWAY_HUMAN_META]?.name ?? 'Jalur keluhan'}</strong>
                  <span>Susunan langkah atau syarat tampil diperbarui</span>
                </div>
              {/each}
              {#each diffSummary.editedTriage as tr (tr.code)}
                <div class="diff-item">
                  <strong>Penanganan: {cleanTechnicalCodes(tr.name)}</strong>
                  <span>{cleanTechnicalCodes(tr.timeframe)}</span>
                </div>
              {/each}
            </div>
          </div>
        {/if}
      {:else if inspectTab === 'pertanyaan'}
        {@const symptomMap = new Map(hydratedInspected.symptoms.map((s) => [s.code, s.label]))}
        <div class="cat-stack">
          {#each PATHWAY_KEYS as key (key)}
            {@const meta = PATHWAY_HUMAN_META[key]}
            {@const pw = (hydratedInspected.pathways ?? []).find((p) => p.code === key)}
            {@const items =
              key === 'RED_FLAG'
                ? hydratedInspected.symptoms.filter((s) => s.isRedFlag)
                : hydratedInspected.symptoms.filter(
                    (s) =>
                      !s.isRedFlag &&
                      (s.complaintCategories.includes(key) ||
                        pw?.steps?.some((st) => st.symptomCode === s.code))
                  )}
            <div class="cat-block">
              <div class="cat-head">
                <strong>{meta.title}</strong>
                <span>{items.length} pertanyaan · {meta.badge}</span>
              </div>
              <div class="q-grid">
                {#each items as s (s.code)}
                  {@const step = pw?.steps?.find((st) => st.symptomCode === s.code)}
                  {@const aType = resolveAnswerTypeCode(s)}
                  <div class="q-card">
                    <div class="q-badges">
                      <span class="soft-pill neutral">{ANSWER_TYPE_HUMAN[aType].short}</span>
                      {#if s.isRedFlag}
                        <span class="soft-pill bad">Langsung ke IGD</span>
                      {:else if step?.showIf}
                        <span class="soft-pill accent">Bersyarat</span>
                      {/if}
                    </div>
                    <strong>{s.label}</strong>
                    <p>{s.questionsByPathway?.[key] ?? s.question}</p>
                    {#if step?.showIf}
                      <small class="gate-note">{formatGateSentence(step.showIf, symptomMap)}</small>
                    {/if}
                    {#if s.options && s.options.length > 0 && !s.isRedFlag}
                      <div class="opt-row">
                        {#each s.options as o (o.id)}
                          <span class="opt-chip">{o.label}</span>
                        {/each}
                      </div>
                    {/if}
                  </div>
                {/each}
              </div>
            </div>
          {/each}
        </div>
      {:else if inspectTab === 'logika'}
        <div class="filter-row">
          {#each ['ALL', 'RED_FLAG', 'DIAGNOSIS', 'TRIAGE', 'DEFAULT'] as t (t)}
            <button
              type="button"
              class="tab-pill sm"
              class:active={ruleFilter === t}
              onclick={() => (ruleFilter = t as typeof ruleFilter)}
            >
              {t === 'ALL' ? `Semua (${hydratedInspected.rules.length})` : RULE_TYPE_HUMAN[t as RuleType].short}
            </button>
          {/each}
        </div>

        <div class="rule-list">
          {#each filteredRules as r (r.code)}
            <div class="rule-card">
              <div class="rule-top">
                <span class={`soft-pill ${r.type === 'RED_FLAG' ? 'bad' : r.type === 'DIAGNOSIS' ? 'accent' : r.type === 'TRIAGE' ? 'warn' : 'neutral'}`}>
                  {RULE_TYPE_HUMAN[r.type].short}
                </span>
                {#if r.cfPakar !== undefined && r.cfPakar !== null}
                  <span class="meta-chip">Bobot keyakinan {Math.round(r.cfPakar * 100)}%</span>
                {/if}
              </div>
              <p class="rule-sentence">
                <strong>Bila</strong> {formatRuleSentence(r.premises, humanLookup)}, <strong>maka</strong>
                {formatConclusionHuman(r, humanLookup).toLowerCase()}.
              </p>
              <span class="rule-explain">{cleanTechnicalCodes(r.explanation)}</span>
            </div>
          {/each}
        </div>
      {:else}
        <div class="edu-block">
          <h4>Profil 5 Gangguan Pencernaan</h4>
          <div class="expand-list">
            {#each hydratedInspected.diseases as d (d.code)}
              <details class="edu-detail">
                <summary>
                  <div>
                    <strong>{cleanTechnicalCodes(d.name)}</strong>
                    <span>{cleanTechnicalCodes(d.shortDescription)}</span>
                  </div>
                  <span class="meta-chip">{formatTriageRangeHuman(d.triageRange)}</span>
                </summary>
                <div class="edu-body">
                  {#if d.overview}
                    <p>{cleanTechnicalCodes(d.overview)}</p>
                  {/if}
                  <div class="edu-cols">
                    <div>
                      <h5>Yang Perlu Dilakukan</h5>
                      <ul>{#each d.educationDo as item}<li>{cleanTechnicalCodes(item)}</li>{/each}</ul>
                    </div>
                    <div>
                      <h5>Yang Perlu Dihindari</h5>
                      <ul>{#each d.educationAvoid as item}<li>{cleanTechnicalCodes(item)}</li>{/each}</ul>
                    </div>
                    <div>
                      <h5>Kapan Harus ke Dokter</h5>
                      <ul>{#each d.educationSeeDoctor as item}<li>{cleanTechnicalCodes(item)}</li>{/each}</ul>
                    </div>
                  </div>
                  {#if d.mythsVsFacts && d.mythsVsFacts.length > 0}
                    <div class="mf-wrap">
                      <h5>Mitos &amp; Fakta</h5>
                      {#each d.mythsVsFacts as mf}
                        <div class="mf-item">
                          <strong>Mitos: {cleanTechnicalCodes(mf.myth)}</strong>
                          <span>Fakta: {cleanTechnicalCodes(mf.fact)}</span>
                        </div>
                      {/each}
                    </div>
                  {/if}
                </div>
              </details>
            {/each}
          </div>
        </div>

        <div class="edu-block">
          <h4>Panduan Edukasi Praktis ({filteredGuides.length} Modul)</h4>
          <div class="expand-list">
            {#each filteredGuides as g (g.code)}
              <details class="edu-detail">
                <summary>
                  <div>
                    <strong>{g.title}</strong>
                    <span>{g.shortDescription}</span>
                  </div>
                  <span class="meta-chip">{g.badgeLabel} · {g.readMinutes} mnt</span>
                </summary>
                <div class="edu-body">
                  {#if g.overview}
                    <p>{g.overview}</p>
                  {/if}
                  {#each g.sections as sec}
                    <div class="sec-item">
                      <h5>{sec.heading}</h5>
                      {#if sec.summary}<p class="sec-sum">{sec.summary}</p>{/if}
                      <ul>{#each sec.points as pt}<li>{pt}</li>{/each}</ul>
                    </div>
                  {/each}
                </div>
              </details>
            {/each}
          </div>
        </div>
      {/if}
    </article>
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
      <form class="modal-form" onsubmit={confirmRevise}>
        <div class="modal-head">
          <h3 id="revise-modal-title">Minta Revisi Versi {reviseTarget.versi}</h3>
          <button type="button" class="modal-x" aria-label="Tutup dialog" disabled={reviseBusy} onclick={() => (reviseTarget = null)}>
            &times;
          </button>
        </div>

        <p class="modal-desc">
          Versi {reviseTarget.versi} akan dikembalikan ke status draf agar dokter dapat memperbaiki pertanyaan, logika,
          atau materi edukasi sebelum divalidasi ulang.
        </p>

        <textarea
          rows="4"
          class="revise-textarea"
          placeholder="Contoh: Mohon sederhanakan kalimat pertanyaan agar mudah dipahami orang awam."
          bind:value={reviseReason}
          disabled={reviseBusy}
        ></textarea>

        <div class="modal-actions">
          <button type="button" class="btn-glass" disabled={reviseBusy} onclick={() => (reviseTarget = null)}>
            Batal
          </button>
          <button type="submit" class="btn-primary" disabled={reviseBusy}>
            {reviseBusy ? 'Mengirim...' : 'Kirim Catatan Revisi'}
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
        <h3 id="publish-modal-title">Terbitkan Versi {publishTarget.versi} ke Aplikasi Pasien</h3>
        <button type="button" class="modal-x" aria-label="Tutup dialog" disabled={publishBusy} onclick={() => (publishTarget = null)}>
          &times;
        </button>
      </div>

      <p class="modal-desc">
        Apakah Anda menyetujui publikasi <strong>Versi {publishTarget.versi}</strong>? Aplikasi Android pasien akan
        otomatis menyinkronkan pertanyaan, logika penentuan, dan panduan edukasi terbaru. Versi sebelumnya akan
        diarsipkan dengan aman.
      </p>

      <div class="modal-actions">
        <button type="button" class="btn-glass" disabled={publishBusy} onclick={() => (publishTarget = null)}>
          Batal
        </button>
        <button type="button" class="btn-primary" disabled={publishBusy} onclick={confirmPublish}>
          {publishBusy ? 'Menerbitkan...' : 'Ya, Setujui & Terbitkan'}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .kb-section {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
  }

  .section-header h2 {
    margin: 0 0 0.2rem;
    font-size: 1.25rem;
    font-weight: 800;
    letter-spacing: -0.025em;
  }

  .section-subtitle {
    margin: 0;
    font-size: 0.85rem;
    color: var(--screna-text-secondary);
    max-width: 78ch;
  }

  .glass-card {
    background: var(--screna-glass-card);
    backdrop-filter: saturate(1.8) blur(18px);
    -webkit-backdrop-filter: saturate(1.8) blur(18px);
    border: 1px solid var(--screna-glass-border);
    box-shadow: var(--screna-glass-specular), var(--screna-shadow-sm);
    border-radius: 22px;
    padding: 1.25rem 1.4rem;
  }

  .summary-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  .summary-card {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .sum-label {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
  }

  .sum-value {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    font-size: 1.5rem;
    font-weight: 800;
    letter-spacing: -0.025em;
  }

  .sum-meta {
    margin: 0;
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
  }

  .soft-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.2rem 0.62rem;
    border-radius: 999px;
    font-size: 0.71rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .soft-pill.ok { background: var(--t3-latar); color: var(--t3-teks); }
  .soft-pill.accent { background: var(--screna-accent-bg); color: var(--nila-gelap); }
  .soft-pill.warn { background: var(--t2-latar); color: var(--t2-teks); }
  .soft-pill.bad { background: var(--t1-latar); color: var(--t1-teks); }
  .soft-pill.neutral { background: var(--screna-surface-2); color: var(--screna-text-secondary); }

  .meta-chip {
    display: inline-flex;
    align-items: center;
    padding: 0.22rem 0.64rem;
    border-radius: 999px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    color: var(--screna-text-secondary);
    font-size: 0.72rem;
    font-weight: 600;
    white-space: nowrap;
  }

  .toast {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.82rem 1.05rem;
    border-radius: 16px;
    font-size: 0.86rem;
    font-weight: 600;
  }

  .toast.success { background: var(--t3-latar); border: 1px solid var(--t3-garis); color: var(--t3-teks); }
  .toast.danger { background: var(--t1-latar); border: 1px solid var(--t1-garis); color: var(--t1-teks); }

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
    padding: 0.34rem 0.8rem;
    font: 600 0.79rem var(--screna-font);
    cursor: pointer;
  }

  .reg-box {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    padding: 0.88rem 1.15rem;
    border-radius: 16px;
    font-size: 0.85rem;
  }

  .reg-box.ok { background: var(--t3-latar); border: 1px solid var(--t3-garis); color: var(--t3-teks); }
  .reg-box.bad { background: var(--t1-latar); border: 1px solid var(--t1-garis); color: var(--t1-teks); }

  .cards-stack {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .version-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem 1.5rem;
    flex-wrap: wrap;
  }

  .version-card.selected {
    border-color: var(--screna-accent-border);
    box-shadow: var(--screna-glass-specular), 0 0 0 1px var(--screna-accent-border);
  }

  .card-info {
    display: flex;
    flex-direction: column;
    gap: 0.42rem;
    flex: 1;
    min-width: 260px;
  }

  .card-title-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .card-title-row h3 {
    margin: 0;
    font-size: 1.04rem;
    font-weight: 800;
  }

  .card-summary {
    margin: 0;
    font-size: 0.84rem;
    color: var(--screna-text);
  }

  .meta-row {
    display: flex;
    gap: 0.5rem 1.25rem;
    flex-wrap: wrap;
    font-size: 0.77rem;
    color: var(--screna-text-secondary);
  }

  .ok-txt { color: var(--t3-teks); }
  .bad-txt { color: var(--t1-teks); }

  .card-actions {
    display: flex;
    align-items: center;
    gap: 0.48rem;
    flex-wrap: wrap;
  }

  .btn-primary,
  .btn-glass {
    min-height: 38px;
    padding: 0.45rem 1rem;
    border-radius: 999px;
    font: 700 0.8rem/1 var(--screna-font);
    cursor: pointer;
    white-space: nowrap;
  }

  .btn-primary {
    border: none;
    background: var(--screna-primary);
    color: #ffffff;
    box-shadow: 0 6px 16px rgba(14, 165, 233, 0.22);
  }

  .btn-primary:disabled,
  .btn-glass:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .btn-glass {
    border: 1px solid var(--screna-glass-border);
    background: var(--screna-glass-strong);
    color: var(--screna-text);
  }

  .btn-glass.warn {
    background: var(--t2-latar);
    border-color: var(--t2-garis);
    color: var(--t2-teks);
  }

  .inspect-panel {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
  }

  .inspect-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .inspect-head h3 {
    margin: 0;
    font-size: 1.08rem;
    font-weight: 800;
  }

  .inspect-sub {
    margin: 0.2rem 0 0;
    font-size: 0.79rem;
    color: var(--screna-text-secondary);
  }

  .inspect-tabs,
  .filter-row {
    display: flex;
    gap: 0.42rem;
    flex-wrap: wrap;
  }

  .tab-pill {
    min-height: 34px;
    padding: 0.36rem 0.88rem;
    border-radius: 999px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface-2);
    color: var(--screna-text-secondary);
    font: 600 0.78rem/1 var(--screna-font);
    cursor: pointer;
  }

  .tab-pill.active {
    background: var(--screna-accent-bg);
    border-color: var(--screna-accent-border);
    color: var(--nila-gelap);
    font-weight: 700;
  }

  .note-box {
    padding: 0.85rem 1rem;
    border-radius: 15px;
    background: var(--t2-latar);
    border: 1px solid var(--t2-garis);
    color: var(--t2-teks);
    font-size: 0.82rem;
  }

  .overview-tiles {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.85rem;
  }

  .ov-tile {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 16px;
    padding: 0.95rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.16rem;
  }

  .ov-tile span { font-size: 0.75rem; font-weight: 600; color: var(--screna-text-secondary); }
  .ov-tile strong { font-size: 1.55rem; font-weight: 800; }
  .ov-tile small { font-size: 0.72rem; color: var(--screna-text-secondary); }

  .plain-note {
    margin: 0;
    font-size: 0.83rem;
    color: var(--screna-text-secondary);
  }

  .diff-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.9rem;
  }

  .diff-card {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 18px;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .diff-card h4 { margin: 0; font-size: 0.9rem; font-weight: 800; }
  .diff-card > p { margin: 0; font-size: 0.76rem; color: var(--screna-text-secondary); }

  .diff-item {
    padding: 0.58rem 0.72rem;
    border-radius: 12px;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    display: flex;
    flex-direction: column;
    gap: 0.12rem;
    font-size: 0.77rem;
  }

  .diff-item span { color: var(--screna-text-secondary); }

  .cat-stack {
    display: flex;
    flex-direction: column;
    gap: 1.05rem;
  }

  .cat-block {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 18px;
    padding: 1rem 1.1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .cat-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .cat-head strong { font-size: 0.93rem; }
  .cat-head span { font-size: 0.75rem; color: var(--screna-text-secondary); font-weight: 600; }

  .q-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 0.7rem;
  }

  .q-card {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 15px;
    padding: 0.85rem 0.95rem;
    display: flex;
    flex-direction: column;
    gap: 0.34rem;
  }

  .q-badges { display: flex; gap: 0.35rem; flex-wrap: wrap; }
  .q-card strong { font-size: 0.86rem; }
  .q-card p { margin: 0; font-size: 0.79rem; color: var(--screna-text-secondary); line-height: 1.42; }
  .gate-note { font-size: 0.72rem; font-weight: 600; color: var(--nila-gelap); }

  .opt-row { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-top: 0.15rem; }
  .opt-chip {
    padding: 0.14rem 0.5rem;
    border-radius: 999px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    font-size: 0.69rem;
    color: var(--screna-text-secondary);
  }

  .rule-list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
    gap: 0.75rem;
  }

  .rule-card {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 16px;
    padding: 0.9rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .rule-top { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
  .rule-sentence { margin: 0; font-size: 0.83rem; line-height: 1.46; color: var(--screna-text); }
  .rule-explain { font-size: 0.75rem; color: var(--screna-text-secondary); line-height: 1.4; }

  .edu-block {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }

  .edu-block h4 {
    margin: 0;
    font-size: 0.86rem;
    font-weight: 800;
    color: var(--screna-text);
  }

  .expand-list {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .edu-detail {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 16px;
    overflow: hidden;
  }

  .edu-detail summary {
    list-style: none;
    cursor: pointer;
    padding: 0.85rem 1rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .edu-detail summary > div {
    display: flex;
    flex-direction: column;
    gap: 0.14rem;
    flex: 1;
    min-width: 220px;
  }

  .edu-detail summary strong { font-size: 0.88rem; }
  .edu-detail summary span { font-size: 0.77rem; color: var(--screna-text-secondary); }

  .edu-body {
    padding: 0 1rem 1rem;
    border-top: 1px solid var(--garis-lembut);
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    font-size: 0.8rem;
  }

  .edu-body p { margin: 0.7rem 0 0; line-height: 1.5; color: var(--screna-text-secondary); }

  .edu-cols {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.75rem;
  }

  .edu-cols h5,
  .mf-wrap h5,
  .sec-item h5 {
    margin: 0 0 0.3rem;
    font-size: 0.76rem;
    font-weight: 800;
    color: var(--screna-text);
  }

  .edu-cols ul,
  .sec-item ul {
    margin: 0;
    padding-left: 1.1rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    color: var(--screna-text-secondary);
    line-height: 1.42;
  }

  .mf-wrap { display: flex; flex-direction: column; gap: 0.45rem; }
  .mf-item {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 12px;
    padding: 0.55rem 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.14rem;
    font-size: 0.77rem;
  }
  .mf-item span { color: var(--screna-text-secondary); }

  .sec-sum { margin: 0 0 0.3rem !important; font-weight: 600; }

  .empty-card {
    text-align: center;
    font-size: 0.86rem;
    color: var(--screna-text-secondary);
  }

  .modal-overlay {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: rgba(15, 23, 42, 0.42);
    backdrop-filter: blur(6px);
    display: grid;
    place-items: center;
    padding: 1rem;
  }

  .modal-box {
    width: 100%;
    max-width: 480px;
    background: var(--screna-surface);
    border: 1px solid var(--screna-glass-border);
    border-radius: 24px;
    padding: 1.4rem 1.5rem;
    box-shadow: var(--screna-shadow-lg);
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.75rem; }
  .modal-head h3 { margin: 0; font-size: 1.1rem; font-weight: 800; }
  .modal-x {
    border: none;
    background: var(--screna-surface-2);
    color: var(--screna-text);
    width: 32px;
    height: 32px;
    border-radius: 999px;
    font-size: 1.2rem;
    cursor: pointer;
  }

  .modal-desc { margin: 0; font-size: 0.85rem; color: var(--screna-text-secondary); line-height: 1.5; }
  .modal-form { display: flex; flex-direction: column; gap: 0.9rem; }
  .revise-textarea {
    width: 100%;
    padding: 0.68rem 0.9rem;
    border-radius: 14px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface-2);
    color: var(--screna-text);
    font: 500 0.85rem/1.4 var(--screna-font);
  }
  .modal-actions { display: flex; justify-content: flex-end; gap: 0.55rem; }

  @media (max-width: 960px) {
    .summary-grid,
    .diff-grid,
    .edu-cols {
      grid-template-columns: 1fr;
    }
    .overview-tiles {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .overview-tiles {
      grid-template-columns: 1fr;
    }
  }
</style>
