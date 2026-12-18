<script lang="ts">
  import { onMount } from 'svelte';
  import type { KbVersionDetail, KbVersionMeta } from '../../shared/api';
  import type { KnowledgeBase, RegressionReport, RuleDefinition } from '../../shared/types';
  import RuleEditor from '../components/RuleEditor.svelte';
  import { api, errorMessage } from '../lib/api';
  import { loadKb } from '../lib/kb.svelte';
  import { formatDateTime } from '../lib/format';
  import { session } from '../lib/session.svelte';

  let { params }: { params: Record<string, string> } = $props();

  let detail = $state<KbVersionDetail | null>(null);
  let kb = $state<KnowledgeBase | null>(null);
  let error = $state<string | null>(null);
  let notice = $state<{ kind: 'ok' | 'danger' | 'warn'; text: string } | null>(null);
  let busy = $state<string | null>(null);
  let editing = $state<{ rule: RuleDefinition | null } | null>(null);
  let typeFilter = $state<string>('ALL');

  const versi = $derived(Number(params.v));
  const meta = $derived(detail?.meta);
  const editable = $derived(meta?.status === 'DRAFT' || meta?.status === 'VALIDATED');
  const isAdmin = $derived(session.user?.peran === 'admin');
  const isDoctor = $derived(session.user?.peran === 'dokter');
  const report = $derived<RegressionReport | null>(detail?.lastRegression ?? null);
  const rules = $derived(
    (detail?.rules ?? [])
      .filter((r) => typeFilter === 'ALL' || r.type === typeFilter)
      .slice()
      .sort((a, b) => a.code.localeCompare(b.code, 'id', { numeric: true }))
  );

  async function load() {
    try {
      const [d, k] = await Promise.all([api.get<KbVersionDetail>(`/api/kb-admin/versions/${params.v}`), loadKb()]);
      detail = d;
      kb = k;
    } catch (e) {
      error = errorMessage(e);
    }
  }
  onMount(load);

  async function action(name: string, fn: () => Promise<unknown>, success: string) {
    busy = name;
    notice = null;
    try {
      await fn();
      await load();
      notice = { kind: 'ok', text: success };
    } catch (e) {
      notice = { kind: 'danger', text: errorMessage(e) };
    } finally {
      busy = null;
    }
  }

  const runRegression = () =>
    action('regresi', async () => {
      const rep = await api.post<RegressionReport>(`/api/kb-admin/versions/${versi}/regression`);
      if (!rep.passed) throw new Error(`Uji regresi GAGAL — sensitivitas red flag ${rep.redFlagSensitivity}%, akurasi triase ${rep.triageAccuracy}%. Lihat rincian di bawah.`);
    }, 'Uji regresi lulus. Versi siap divalidasi dokter.');
  const validate = () =>
    action('validasi', () => api.post<KbVersionMeta>(`/api/kb-admin/versions/${versi}/validate`), 'Versi tervalidasi secara klinis.');
  const publish = () => {
    if (!confirm(`Publikasikan v${versi}? Seluruh skrining baru (web & sinkronisasi Android) akan memakai versi ini.`)) return;
    void action('publikasi', async () => {
      await api.post<KbVersionMeta>(`/api/kb-admin/versions/${versi}/publish`);
      await loadKb(true);
    }, `v${versi} dipublikasikan.`);
  };
  const removeRule = (code: string) => {
    if (!confirm(`Hapus aturan ${code} dari draf v${versi}?`)) return;
    void action('hapus', () => api.del(`/api/kb-admin/versions/${versi}/rules/${code}`), `Aturan ${code} dihapus.`);
  };

  const typeClass: Record<string, string> = { RED_FLAG: 'red', DIAGNOSIS: '', TRIAGE: 'amber', DEFAULT: 'gray' };
  const statusClass: Record<string, string> = { DRAFT: 'gray', VALIDATED: 'amber', PUBLISHED: 'green', ARCHIVED: 'gray' };
</script>

<div class="container stack">
  <a href="#/kb" class="small">← Semua versi</a>
  {#if error}
    <div class="alert danger">{error}</div>
  {:else if !detail || !meta || !kb}
    <div class="spinner"></div>
  {:else}
    <div class="card stack">
      <div class="row between">
        <h1 style="margin:0">Basis pengetahuan v{meta.versi}</h1>
        <span class="badge {statusClass[meta.status]}">{meta.status}</span>
      </div>
      <p class="small muted" style="margin:0">
        {meta.catatan ?? ''} · dibuat oleh {meta.dibuatOleh ?? '-'} · diperbarui {formatDateTime(meta.updatedAt)}
        {#if meta.divalidasiDokter}· divalidasi {meta.divalidasiDokter}{/if}
        {#if meta.dipublikasikanOleh}· dipublikasikan {meta.dipublikasikanOleh}{/if}
      </p>

      <ol class="flow small">
        <li class:done={meta.ujiRegresiLulus}>Uji regresi {meta.ujiRegresiLulus ? '✓' : ''}</li>
        <li class:done={meta.status === 'VALIDATED' || meta.status === 'PUBLISHED' || (meta.status === 'ARCHIVED' && !!meta.divalidasiDokter)}>Validasi dokter</li>
        <li class:done={meta.status === 'PUBLISHED' || meta.status === 'ARCHIVED'}>Publikasi</li>
      </ol>

      {#if editable}
        <div class="row">
          <button class="btn secondary" disabled={busy !== null} onclick={runRegression}>
            {busy === 'regresi' ? 'Menguji…' : 'Jalankan uji regresi'}
          </button>
          {#if isDoctor}
            <button class="btn" disabled={busy !== null || meta.status !== 'DRAFT' || !meta.ujiRegresiLulus} onclick={validate}>
              {busy === 'validasi' ? 'Memvalidasi…' : 'Validasi klinis'}
            </button>
          {/if}
          {#if isAdmin}
            <button class="btn" disabled={busy !== null || meta.status !== 'VALIDATED'} onclick={publish}>
              {busy === 'publikasi' ? 'Memublikasikan…' : 'Publikasikan'}
            </button>
          {/if}
        </div>
        {#if isAdmin && meta.status === 'DRAFT' && meta.ujiRegresiLulus}
          <p class="small muted" style="margin:0">Menunggu validasi klinis oleh dokter terverifikasi.</p>
        {/if}
      {/if}
      {#if notice}<div class="alert {notice.kind}">{notice.text}</div>{/if}
    </div>

    {#if report}
      <section class="card flat stack">
        <div class="row between">
          <h2 style="margin:0">Laporan uji regresi</h2>
          <span class="badge {report.passed ? 'green' : 'red'}">{report.passed ? 'LULUS' : 'GAGAL'}</span>
        </div>
        <div class="grid">
          <div class="stat"><span class="value">{report.redFlagSensitivity}%</span><span class="label">Sensitivitas red flag (wajib 100%)</span></div>
          <div class="stat"><span class="value">{report.triageAccuracy}%</span><span class="label">Akurasi triase {report.totalVignettes} vinyet (≥ 90%)</span></div>
          <div class="stat"><span class="value">{report.tcDetails.filter((t) => t.passed).length}/{report.tcDetails.length}</span><span class="label">Test case mesin lulus</span></div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Kondisi</th><th>Vinyet</th><th>Akurasi dugaan</th><th>Akurasi triase</th></tr></thead>
            <tbody>
              {#each Object.entries(report.conditionAccuracy) as [code, c] (code)}
                <tr>
                  <td>{code} · {kb.diseases.find((d) => d.code === code)?.name ?? code}</td>
                  <td>{c.total}</td>
                  <td>{c.diseaseAccuracy}%</td>
                  <td>{c.triageAccuracy}%</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {#if report.tcDetails.some((t) => !t.passed) || report.vignetteDetails.some((v) => !v.passed)}
          <div class="alert danger stack tight">
            <strong>Kasus yang gagal</strong>
            {#each report.tcDetails.filter((t) => !t.passed) as t (t.id)}
              <span class="small">{t.id} — {t.title}: harap {t.expectedTriage}, hasil {t.actualTriage} (aturan: {t.firedRules.join(', ') || '-'})</span>
            {/each}
            {#each report.vignetteDetails.filter((v) => !v.passed) as v (v.id)}
              <span class="small">{v.id} [{v.category}] {v.desc}: harap {v.expectedTriage}/{v.expectedDisease ?? '-'}, hasil {v.actualTriage}/{v.actualDisease ?? '-'}</span>
            {/each}
          </div>
        {/if}
      </section>
    {/if}

    <section class="card flat stack">
      <div class="row between">
        <h2 style="margin:0">Aturan ({detail.rules.length})</h2>
        <div class="row">
          <select bind:value={typeFilter} style="width:auto" aria-label="Filter jenis aturan">
            <option value="ALL">Semua jenis</option>
            <option value="RED_FLAG">Red flag</option>
            <option value="DIAGNOSIS">Diagnosis</option>
            <option value="TRIAGE">Triase</option>
            <option value="DEFAULT">Default</option>
          </select>
          {#if editable}<button class="btn sm" onclick={() => (editing = { rule: null })}>+ Aturan baru</button>{/if}
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Kode</th><th>Jenis</th><th>Prio</th><th>Ekspresi → konklusi</th><th>Status</th>{#if editable}<th></th>{/if}</tr></thead>
          <tbody>
            {#each rules as r (r.code)}
              <tr>
                <td><strong>{r.code}</strong></td>
                <td><span class="badge {typeClass[r.type]}">{r.type}</span></td>
                <td>{r.priority}</td>
                <td>
                  <code>{r.expression}</code> → <strong>{r.conclusion}</strong>
                  <div class="small muted">{r.conclusionLabel}</div>
                </td>
                <td><span class="badge {r.validationStatus === 'VALIDATED' ? 'green' : 'gray'}">{r.validationStatus}</span></td>
                {#if editable}
                  <td class="actions">
                    <button class="btn ghost sm" onclick={() => (editing = { rule: r })}>Ubah</button>
                    <button class="btn ghost sm" onclick={() => removeRule(r.code)}>Hapus</button>
                  </td>
                {/if}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>
  {/if}
</div>

{#if editing && kb}
  <RuleEditor
    {versi}
    {kb}
    rule={editing.rule}
    onclose={() => (editing = null)}
    onsaved={(d) => {
      detail = d;
      editing = null;
      notice = { kind: 'warn', text: 'Aturan tersimpan. Versi kembali ke DRAF — jalankan uji regresi lalu minta validasi dokter.' };
    }}
  />
{/if}

<style>
  ol.flow {
    display: flex;
    gap: 0.5rem;
    list-style: none;
    padding: 0;
    margin: 0;
    flex-wrap: wrap;
  }
  ol.flow li {
    padding: 0.3rem 0.75rem;
    border-radius: 999px;
    background: #eef1f1;
    color: var(--muted);
    font-weight: 600;
  }
  ol.flow li.done {
    background: var(--ok-bg);
    color: var(--ok);
  }
  td.actions {
    white-space: nowrap;
  }
</style>
