<script lang="ts">
  import { onMount } from 'svelte';
  import { buildHumanLookup, formatRuleSentence, formatTriageRangeHuman, factHumanName } from '../../shared/clinicalLabels';
  import type { KbVersionDetail, KbVersionMeta } from '../../shared/api';
  import type {
    ContextFact,
    DiseaseInfo,
    KnowledgeBase,
    RegressionReport,
    RuleDefinition,
    SymptomInfo,
    TriageInfo,
  } from '../../shared/types';
  import RuleEditor from '../components/RuleEditor.svelte';
  import SymptomEditor from '../components/kb/SymptomEditor.svelte';
  import DiseaseEditor from '../components/kb/DiseaseEditor.svelte';
  import TriageEditor from '../components/kb/TriageEditor.svelte';
  import ContextFactEditor from '../components/kb/ContextFactEditor.svelte';
  import { api, errorMessage } from '../lib/api';
  import { loadKb } from '../lib/kb.svelte';
  import { formatDateTime } from '../lib/format';
  import { session } from '../lib/session.svelte';
  import { diffKb, type KbChange } from '../lib/kbDiff';
  import { CATEGORY_LABEL, PAIN_REGION_LABEL, RULE_TYPE_LABEL, STATUS_LABEL } from '../lib/kbLabels';

  let { params }: { params: Record<string, string> } = $props();

  type Tab = 'perubahan' | 'aturan' | 'gejala' | 'penyakit' | 'triase' | 'durasi' | 'regresi';
  type Editing =
    | { kind: 'rule'; rule: RuleDefinition | null }
    | { kind: 'symptom'; symptom: SymptomInfo | null }
    | { kind: 'disease'; disease: DiseaseInfo }
    | { kind: 'triage'; triage: TriageInfo }
    | { kind: 'fact'; fact: ContextFact };

  let detail = $state.raw<KbVersionDetail | null>(null);
  let base = $state.raw<KbVersionDetail | null>(null);
  let kb = $state.raw<KnowledgeBase | null>(null);
  let error = $state<string | null>(null);
  let notice = $state<{ kind: 'ok' | 'danger' | 'warn'; text: string } | null>(null);
  let busy = $state<string | null>(null);
  let editing = $state<Editing | null>(null);
  let tab = $state<Tab | null>(null);
  let typeFilter = $state<string>('ALL');

  const versi = $derived(Number(params.v));
  const meta = $derived(detail?.meta);
  const editable = $derived(meta?.status === 'DRAFT' || meta?.status === 'VALIDATED');
  const isAdmin = $derived(session.user?.peran === 'admin');
  const isPakar = $derived(session.user?.peran === 'dokter');
  // Hanya pakar yang mengubah isi klinis; pengubah draf tidak boleh memvalidasinya (empat mata).
  const canEdit = $derived(editable && isPakar);
  const isContributor = $derived(detail?.kontributor.some((k) => k.userId === session.user?.id) ?? false);
  const report = $derived<RegressionReport | null>(detail?.lastRegression ?? null);

  /** Versi pembanding: versi terbit untuk draf; versi sebelumnya untuk versi lama. */
  const baseVersion = $derived.by(() => {
    if (!meta || !kb) return null;
    const v = editable ? kb.version : meta.versi - 1;
    return v >= 1 && v !== meta.versi ? v : null;
  });
  const changes = $derived<KbChange[]>(detail && base ? diffKb(base, detail) : []);
  const changeAreas = $derived([...new Set(changes.map((c) => c.area))]);
  const activeTab = $derived<Tab>(tab ?? (baseVersion && editable ? 'perubahan' : 'aturan'));

  /** KB draf untuk editor aturan: kode gejala/penyakit diambil dari draf, bukan versi terbit. */
  const draftKb = $derived<KnowledgeBase | null>(
    detail && kb
      ? {
          ...kb,
          version: detail.meta.versi,
          symptoms: detail.symptoms,
          diseases: detail.diseases,
          triageLevels: detail.triageLevels,
          contextFacts: detail.contextFacts,
          rules: detail.rules,
        }
      : null
  );

  const rules = $derived(
    (detail?.rules ?? [])
      .filter((r) => typeFilter === 'ALL' || r.type === typeFilter)
      .slice()
      .sort((a, b) => a.code.localeCompare(b.code, 'id', { numeric: true }))
  );
  const symptoms = $derived(
    (detail?.symptoms ?? [])
      .slice()
      .sort((a, b) => Number(b.isRedFlag) - Number(a.isRedFlag) || a.code.localeCompare(b.code, 'id', { numeric: true }))
  );
  const durationRules = $derived(
    (detail?.rules ?? [])
      .filter((r) => r.premises.some((p) => p.factCode === 'F01'))
      .sort((a, b) => a.code.localeCompare(b.code, 'id', { numeric: true }))
  );

  async function load() {
    try {
      const [d, k] = await Promise.all([api.get<KbVersionDetail>(`/api/kb-admin/versions/${params.v}`), loadKb()]);
      kb = k;
      detail = d;
      if (baseVersion) base = await api.get<KbVersionDetail>(`/api/kb-admin/versions/${baseVersion}`);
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
    action(
      'regresi',
      async () => {
        const rep = await api.post<RegressionReport>(`/api/kb-admin/versions/${versi}/regression`);
        if (!rep.passed) {
          tab = 'regresi';
          throw new Error(
            `Uji regresi gagal: sensitivitas tanda bahaya ${rep.redFlagSensitivity}%, akurasi triase ${rep.triageAccuracy}%. Lihat tab Uji regresi.`
          );
        }
      },
      'Uji regresi lulus. Draf siap divalidasi pakar yang tidak mengubahnya.'
    );
  const validate = () =>
    action('validasi', () => api.post<KbVersionMeta>(`/api/kb-admin/versions/${versi}/validate`), 'Draf tervalidasi secara klinis. Admin dapat menerbitkannya.');
  const publish = () => {
    if (!confirm(`Terbitkan v${versi}? Aplikasi Android akan mengunduh dan memakai versi ini untuk skrining berikutnya.`)) return;
    void action(
      'publikasi',
      async () => {
        await api.post<KbVersionMeta>(`/api/kb-admin/versions/${versi}/publish`);
        await loadKb(true);
      },
      `v${versi} diterbitkan.`
    );
  };
  const removeRule = (code: string) => {
    if (!confirm(`Hapus aturan ${code} dari draf v${versi}?`)) return;
    void action('hapus', () => api.del(`/api/kb-admin/versions/${versi}/rules/${code}`), `Aturan ${code} dihapus dari draf.`);
  };

  function saved(d: KbVersionDetail, what: string) {
    detail = d;
    editing = null;
    notice = {
      kind: 'warn',
      text: `${what} tersimpan. Draf perlu diuji regresi lagi, lalu divalidasi pakar lain.`,
    };
  }

  const typeClass: Record<string, string> = { RED_FLAG: 'red', DIAGNOSIS: '', TRIAGE: 'amber', DEFAULT: 'gray' };
  const statusClass: Record<string, string> = { DRAFT: 'gray', VALIDATED: 'amber', PUBLISHED: 'green', ARCHIVED: 'gray' };
  const kindLabel: Record<string, string> = { tambah: 'Baru', hapus: 'Dihapus', ubah: 'Diubah' };
  const kindClass: Record<string, string> = { tambah: 'green', hapus: 'red', ubah: 'amber' };
  const eduSections = (d: DiseaseInfo) => [
    { title: 'Yang dapat dilakukan', items: d.educationDo },
    { title: 'Yang perlu dihindari', items: d.educationAvoid },
    { title: 'Segera ke dokter bila', items: d.educationSeeDoctor },
  ];
  const premiseText = (r: RuleDefinition) =>
    r.premises
      .filter((p) => p.factCode === 'F01')
      .map((p) => `${{ GTE: '≥', GT: '>', LT: '<', LTE: '≤', EQ: '=', NEQ: '≠' }[p.operator] ?? p.operator} ${p.value} hari`)
      .join(', ');
</script>

<div class="container wide stack">
  <a href="#/kb" class="small">Kembali ke semua versi</a>
  {#if error}
    <div class="alert danger">{error}</div>
  {:else if !detail || !meta || !kb}
    <div class="spinner" role="status" aria-label="Memuat"></div>
  {:else}
    <section class="card stack head" aria-labelledby="judul-versi">
      <div class="row between">
        <h1 id="judul-versi" style="margin:0">Basis pengetahuan v{meta.versi}</h1>
        <span class="badge {statusClass[meta.status]}">{STATUS_LABEL[meta.status]}</span>
      </div>
      <p class="small muted" style="margin:0">
        {meta.catatan ?? ''} · dibuat oleh {meta.dibuatOleh ?? '-'} · diperbarui {formatDateTime(meta.updatedAt)}
        {#if meta.divalidasiDokter}· divalidasi {meta.divalidasiDokter}{/if}
        {#if meta.dipublikasikanOleh}· diterbitkan {meta.dipublikasikanOleh}{/if}
      </p>

      <ol class="flow" aria-label="Tahap persetujuan">
        <li class="done">Draf disusun pakar</li>
        <li class:done={meta.ujiRegresiLulus}>Uji regresi lulus</li>
        <li class:done={meta.status === 'VALIDATED' || meta.status === 'PUBLISHED' || (meta.status === 'ARCHIVED' && !!meta.divalidasiDokter)}>
          Divalidasi pakar lain
        </li>
        <li class:done={meta.status === 'PUBLISHED' || meta.status === 'ARCHIVED'}>Diterbitkan admin</li>
      </ol>

      {#if editable}
        <div class="row">
          <button class="btn secondary" disabled={busy !== null} onclick={runRegression}>
            {busy === 'regresi' ? 'Menguji…' : 'Jalankan uji regresi'}
          </button>
          {#if isPakar}
            <button
              class="btn"
              disabled={busy !== null || meta.status !== 'DRAFT' || !meta.ujiRegresiLulus || isContributor}
              onclick={validate}
            >
              {busy === 'validasi' ? 'Memvalidasi…' : 'Validasi klinis'}
            </button>
          {/if}
          {#if isAdmin}
            <button class="btn" disabled={busy !== null || meta.status !== 'VALIDATED'} onclick={publish}>
              {busy === 'publikasi' ? 'Menerbitkan…' : 'Terbitkan'}
            </button>
          {/if}
        </div>
        <p class="small muted" style="margin:0">
          {#if isPakar && isContributor}
            Anda ikut mengubah draf ini, jadi validasinya harus dilakukan pakar lain.
          {:else if isPakar && meta.status === 'DRAFT' && !meta.ujiRegresiLulus}
            Validasi aktif setelah uji regresi lulus.
          {:else if isAdmin && meta.status === 'DRAFT'}
            {meta.ujiRegresiLulus ? 'Uji regresi lulus. Menunggu' : 'Menunggu uji regresi dan'} validasi oleh pakar yang tidak mengubah
            draf ini. Admin hanya meninjau dan menerbitkan.
          {:else if isAdmin && meta.status === 'VALIDATED'}
            Draf sudah divalidasi. Tinjau tab Perubahan sebelum menerbitkan.
          {/if}
          {#if detail.kontributor.length}
            Diubah oleh {detail.kontributor.map((k) => k.nama).join(', ')}.
          {/if}
        </p>
      {/if}
      {#if notice}<div class="alert {notice.kind}" role="status">{notice.text}</div>{/if}
    </section>

    <div class="tabs wrap" role="tablist" aria-label="Isi basis pengetahuan">
      {#if baseVersion}
        <button role="tab" aria-selected={activeTab === 'perubahan'} class:active={activeTab === 'perubahan'} onclick={() => (tab = 'perubahan')}>
          Perubahan <span class="count">{changes.length}</span>
        </button>
      {/if}
      <button role="tab" aria-selected={activeTab === 'aturan'} class:active={activeTab === 'aturan'} onclick={() => (tab = 'aturan')}>
        Aturan <span class="count">{detail.rules.length}</span>
      </button>
      <button role="tab" aria-selected={activeTab === 'gejala'} class:active={activeTab === 'gejala'} onclick={() => (tab = 'gejala')}>
        Gejala <span class="count">{detail.symptoms.length}</span>
      </button>
      <button role="tab" aria-selected={activeTab === 'penyakit'} class:active={activeTab === 'penyakit'} onclick={() => (tab = 'penyakit')}>
        Penyakit &amp; edukasi
      </button>
      <button role="tab" aria-selected={activeTab === 'triase'} class:active={activeTab === 'triase'} onclick={() => (tab = 'triase')}>Triase</button>
      <button role="tab" aria-selected={activeTab === 'durasi'} class:active={activeTab === 'durasi'} onclick={() => (tab = 'durasi')}>
        Durasi &amp; konteks
      </button>
      <button role="tab" aria-selected={activeTab === 'regresi'} class:active={activeTab === 'regresi'} onclick={() => (tab = 'regresi')}>
        Uji regresi
        {#if report}<span class="dot {report.passed ? 'ok' : 'bad'}" aria-label={report.passed ? 'lulus' : 'gagal'}></span>{/if}
      </button>
    </div>

    {#if activeTab === 'perubahan'}
      <section class="stack" aria-label="Perubahan">
        {#if !base}
          <div class="spinner" role="status" aria-label="Memuat pembanding"></div>
        {:else if changes.length === 0}
          <div class="card center muted">Belum ada perubahan dibanding v{baseVersion}.</div>
        {:else}
          <p class="muted" style="margin:0">
            {changes.length} perubahan dibanding v{baseVersion}{editable ? ' yang sedang dipakai aplikasi' : ''}. Validator dan
            admin meninjau daftar ini sebelum menyetujui.
          </p>
          {#each changeAreas as area (area)}
            <h2 class="area">{area}</h2>
            {#each changes.filter((c) => c.area === area) as c (c.area + c.code)}
              <article class="card flat change">
                <div class="row between">
                  <strong>{c.title}</strong>
                  <span class="badge {kindClass[c.kind]}">{kindLabel[c.kind]}</span>
                </div>
                {#if c.fields.length}
                  <dl class="fields">
                    {#each c.fields as f (f.field)}
                      {#if f.items}
                        <div class="f list">
                          <dt>{f.field}</dt>
                          <dd>
                            {#if f.reordered}<p class="small muted" style="margin:0 0 0.3rem">Hanya urutan yang berubah.</p>{/if}
                            <ul class="items">
                              {#each f.items as it, i (i)}
                                <li class={it.state}>
                                  {#if it.state !== 'sama'}<span class="mark">{it.state === 'tambah' ? 'Baru' : 'Dihapus'}</span>{/if}
                                  <span class="txt">{it.text}</span>
                                </li>
                              {/each}
                            </ul>
                          </dd>
                        </div>
                      {:else}
                        <div class="f">
                          <dt>{f.field}</dt>
                          <dd class="before"><span class="visually-hidden">Sebelum: </span>{f.before}</dd>
                          <dd class="after"><span class="visually-hidden">Sesudah: </span>{f.after}</dd>
                        </div>
                      {/if}
                    {/each}
                  </dl>
                {/if}
              </article>
            {/each}
          {/each}
        {/if}
      </section>
    {:else if activeTab === 'aturan'}
      <section class="card flat stack" aria-label="Aturan">
        <div class="row between">
          <select bind:value={typeFilter} style="width:auto" aria-label="Saring jenis aturan">
            <option value="ALL">Semua jenis</option>
            {#each Object.entries(RULE_TYPE_LABEL) as [v, l] (v)}<option value={v}>{l}</option>{/each}
          </select>
          {#if canEdit}<button class="btn sm" onclick={() => (editing = { kind: 'rule', rule: null })}>Aturan baru</button>{/if}
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Jenis</th><th>Urutan</th><th>Ringkasan Aturan</th>{#if canEdit}<th><span class="visually-hidden">Aksi</span></th>{/if}</tr>
            </thead>
            <tbody>
              {#each rules as r (r.code)}
                {@const lookup = buildHumanLookup(detail.symptoms, detail.diseases, detail.triageLevels, detail.contextFacts)}
                <tr>
                  <td><span class="badge {typeClass[r.type]}">{RULE_TYPE_LABEL[r.type]}</span></td>
                  <td>{r.priority}</td>
                  <td>
                    <div>Bila <strong>{formatRuleSentence(r.premises, lookup)}</strong></div>
                    {#if r.cfPakar !== undefined}
                      <span class="badge" style="margin-top:0.25rem">Keyakinan {Math.round(r.cfPakar * 100)}%</span>
                    {/if}
                    <div class="small muted">{r.conclusionLabel}</div>
                  </td>
                  {#if canEdit}
                    <td class="actions">
                      <button class="btn ghost sm" onclick={() => (editing = { kind: 'rule', rule: r })}>Ubah</button>
                      <button class="btn ghost sm" onclick={() => removeRule(r.code)}>Hapus</button>
                    </td>
                  {/if}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </section>
    {:else if activeTab === 'gejala'}
      <section class="card flat stack" aria-label="Gejala">
        <div class="row between">
          <p class="small muted" style="margin:0">Tanda bahaya ditanyakan lebih dulu untuk semua keluhan; gejala lain sesuai keluhan yang dipilih pasien.</p>
          {#if canEdit}<button class="btn sm" onclick={() => (editing = { kind: 'symptom', symptom: null })}>Gejala baru</button>{/if}
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Pertanyaan</th><th>Ditanyakan untuk</th>{#if canEdit}<th><span class="visually-hidden">Aksi</span></th>{/if}</tr>
            </thead>
            <tbody>
              {#each symptoms as s (s.code)}
                <tr>
                  <td>
                    {s.question}
                    <div class="small muted">
                      {s.label}{s.painRegion ? ` · lokasi: ${PAIN_REGION_LABEL[s.painRegion] ?? s.painRegion}` : ''}
                    </div>
                  </td>
                  <td>
                    {#each s.complaintCategories as c (c)}
                      <span class="badge {c === 'RED_FLAG' ? 'red' : 'gray'}">{CATEGORY_LABEL[c] ?? c}</span>
                    {/each}
                  </td>
                  {#if canEdit}
                    <td class="actions"><button class="btn ghost sm" onclick={() => (editing = { kind: 'symptom', symptom: s })}>Ubah</button></td>
                  {/if}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </section>
    {:else if activeTab === 'penyakit'}
      <section class="stack" aria-label="Penyakit dan edukasi">
        {#each detail.diseases as d (d.code)}
          {@const lookup = buildHumanLookup(detail.symptoms, detail.diseases, detail.triageLevels, detail.contextFacts)}
          <article class="card flat stack tight">
            <div class="row between">
              <h2 class="sub">{d.name}</h2>
              {#if canEdit}<button class="btn ghost sm" onclick={() => (editing = { kind: 'disease', disease: d })}>Ubah</button>{/if}
            </div>
            <p style="margin:0">{d.shortDescription}</p>
            <p class="small muted" style="margin:0">
              Rentang penanganan {formatTriageRangeHuman(d.triageRange)} · gejala terkait {d.relatedSymptoms.map((c) => factHumanName(c, lookup)).join(', ')}
            </p>
            <div class="edu">
              {#each eduSections(d) as sec (sec.title)}
                <div>
                  <h3>{sec.title}</h3>
                  {#if sec.items.length}
                    <ul>{#each sec.items as it (it)}<li>{it}</li>{/each}</ul>
                  {:else}
                    <p class="small muted">Tidak ada.</p>
                  {/if}
                </div>
              {/each}
            </div>
          </article>
        {/each}
      </section>
    {:else if activeTab === 'triase'}
      <section class="stack" aria-label="Tingkat triase">
        {#each detail.triageLevels as t (t.code)}
          <article class="card flat triage" style="--tc:{t.colorHex}">
            <div class="row between">
              <h2 class="sub">{t.name}</h2>
              {#if canEdit}<button class="btn ghost sm" onclick={() => (editing = { kind: 'triage', triage: t })}>Ubah</button>{/if}
            </div>
            <p style="margin:0"><strong>Kapan bertindak:</strong> {t.timeframe}</p>
            <p style="margin:0">{t.recommendation}</p>
            <p class="small muted" style="margin:0">
              Pengingat cek ulang: {t.reminderHours ? `${t.reminderHours} jam setelah skrining` : 'tidak ada'}
            </p>
            {#if t.dontList?.length}
              <ul class="small">{#each t.dontList as x (x)}<li>{x}</li>{/each}</ul>
            {/if}
          </article>
        {/each}
      </section>
    {:else if activeTab === 'durasi'}
      <section class="stack" aria-label="Durasi dan fakta konteks">
        <div class="card flat stack tight">
          <h2 class="sub">Ambang durasi di aturan</h2>
          <p class="small muted" style="margin:0">
            Batas hari yang menentukan penanganan diatur di syarat aturan lama keluhan berikut. Ubah lewat tab Aturan.
          </p>
          <ul class="small" style="margin:0">
            {#each durationRules as r (r.code)}
              <li>Durasi {premiseText(r)} - <span class="muted">{r.conclusionLabel}</span></li>
            {/each}
          </ul>
        </div>
        {#each detail.contextFacts as f (f.code)}
          <article class="card flat stack tight">
            <div class="row between">
              <h2 class="sub">{f.label}</h2>
              {#if canEdit}<button class="btn ghost sm" onclick={() => (editing = { kind: 'fact', fact: f })}>Ubah</button>{/if}
            </div>
            {#if f.description}<p style="margin:0">{f.description}</p>{/if}
            {#if f.quickChips?.length}
              <div class="row">
                {#each f.quickChips as c (c.value)}<span class="chip">{c.label} <span class="muted">= {c.value} hari</span></span>{/each}
              </div>
            {/if}
          </article>
        {/each}
      </section>
    {:else}
      <section class="card flat stack" aria-label="Uji regresi">
        {#if !report}
          <p class="muted" style="margin:0">Uji regresi belum dijalankan untuk versi ini.</p>
        {:else}
          <div class="row between">
            <h2 class="sub">Laporan uji regresi</h2>
            <span class="badge {report.passed ? 'green' : 'red'}">{report.passed ? 'Lulus' : 'Gagal'}</span>
          </div>
          <div class="grid">
            <div class="stat"><span class="value">{report.redFlagSensitivity}%</span><span class="label">Sensitivitas tanda bahaya (wajib 100%)</span></div>
            <div class="stat"><span class="value">{report.triageAccuracy}%</span><span class="label">Akurasi triase {report.totalVignettes} vinyet (≥ 90%)</span></div>
            <div class="stat"><span class="value">{report.tcDetails.filter((t) => t.passed).length}/{report.tcDetails.length}</span><span class="label">Kasus uji mesin lulus</span></div>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Kondisi</th><th>Vinyet</th><th>Akurasi dugaan</th><th>Akurasi triase</th></tr></thead>
              <tbody>
                {#each Object.entries(report.conditionAccuracy) as [code, c] (code)}
                  <tr>
                    <td>{code} · {detail.diseases.find((d) => d.code === code)?.name ?? code}</td>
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
                <span class="small">{t.id} - {t.title}: harap {t.expectedTriage}, hasil {t.actualTriage} (aturan: {t.firedRules.join(', ') || '-'})</span>
              {/each}
              {#each report.vignetteDetails.filter((v) => !v.passed) as v (v.id)}
                <span class="small">{v.id} [{v.category}] {v.desc}: harap {v.expectedTriage}/{v.expectedDisease ?? '-'}, hasil {v.actualTriage}/{v.actualDisease ?? '-'}</span>
              {/each}
            </div>
          {/if}
        {/if}
      </section>
    {/if}
  {/if}
</div>

{#if editing && detail && draftKb}
  {#if editing.kind === 'rule'}
    <RuleEditor {versi} kb={draftKb} rule={editing.rule} onclose={() => (editing = null)} onsaved={(d) => saved(d, 'Aturan')} />
  {:else if editing.kind === 'symptom'}
    <SymptomEditor
      {versi}
      symptom={editing.symptom}
      existingCodes={detail.symptoms.map((s) => s.code)}
      onclose={() => (editing = null)}
      onsaved={(d) => saved(d, 'Gejala')}
    />
  {:else if editing.kind === 'disease'}
    <DiseaseEditor {versi} disease={editing.disease} symptoms={detail.symptoms} onclose={() => (editing = null)} onsaved={(d) => saved(d, 'Penyakit dan edukasi')} />
  {:else if editing.kind === 'triage'}
    <TriageEditor {versi} triage={editing.triage} onclose={() => (editing = null)} onsaved={(d) => saved(d, 'Tingkat triase')} />
  {:else}
    <ContextFactEditor {versi} fact={editing.fact} onclose={() => (editing = null)} onsaved={(d) => saved(d, 'Fakta konteks')} />
  {/if}
{/if}

<style>
  .wide {
    max-width: 1040px;
  }
  ol.flow {
    display: flex;
    gap: 0.4rem;
    list-style: none;
    padding: 0;
    margin: 0;
    flex-wrap: wrap;
    counter-reset: tahap;
  }
  ol.flow li {
    counter-increment: tahap;
    padding: 0.3rem 0.8rem;
    border-radius: 999px;
    background: var(--kertas);
    border: 1px solid var(--garis);
    color: var(--abu);
    font-weight: 700;
    font-size: 0.88rem;
  }
  ol.flow li::before {
    content: counter(tahap) '. ';
  }
  ol.flow li.done {
    background: var(--t3-latar);
    border-color: color-mix(in srgb, var(--t3) 35%, transparent);
    color: var(--t3-teks);
  }
  .tabs.wrap {
    flex-wrap: wrap;
    max-width: 100%;
  }
  .tabs.wrap button {
    white-space: nowrap;
  }
  .f.list {
    grid-template-columns: 11rem 1fr;
  }
  .f.list dd {
    padding: 0;
  }
  .items {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.3rem;
  }
  .items li {
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
    padding: 0.35rem 0.6rem;
    border-radius: var(--r-kecil);
    font-size: 0.93rem;
    color: var(--abu);
  }
  .items li.tambah {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }
  .items li.hapus {
    background: var(--t1-latar);
    color: var(--t1-teks);
  }
  .items li.hapus .txt {
    text-decoration: line-through;
  }
  .mark {
    flex: none;
    font-weight: 700;
    font-size: 0.8rem;
  }
  .count {
    font-weight: 500;
    color: var(--abu);
    margin-left: 0.2rem;
  }
  .dot {
    display: inline-block;
    width: 0.55rem;
    height: 0.55rem;
    border-radius: 50%;
    margin-left: 0.35rem;
  }
  .dot.ok {
    background: var(--t3);
  }
  .dot.bad {
    background: var(--t1);
  }
  .sub {
    margin: 0;
    font-size: 1.12rem;
  }
  .area {
    margin: 0.75rem 0 0;
    font-size: 1.15rem;
  }
  .change {
    display: grid;
    gap: 0.6rem;
  }
  .fields {
    margin: 0;
    display: grid;
    gap: 0.6rem;
  }
  .f {
    display: grid;
    grid-template-columns: 11rem 1fr 1fr;
    gap: 0.6rem;
    align-items: start;
  }
  .f dt {
    font-weight: 700;
    font-size: 0.92rem;
    padding-top: 0.45rem;
  }
  .f dd {
    margin: 0;
    padding: 0.45rem 0.65rem;
    border-radius: var(--r-kecil);
    white-space: pre-wrap;
    font-size: 0.93rem;
  }
  .before {
    background: var(--t1-latar);
    color: var(--t1-teks);
    text-decoration: line-through;
    text-decoration-color: color-mix(in srgb, var(--t1) 45%, transparent);
  }
  .after {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }
  .edu {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 0.75rem 1.25rem;
  }
  .edu h3 {
    font-size: 0.95rem;
    margin: 0.25rem 0;
  }
  .edu ul {
    margin: 0;
    padding-left: 1.1rem;
    font-size: 0.93rem;
  }
  .triage {
    display: grid;
    gap: 0.45rem;
    border: 1px solid var(--screna-border);
    border-radius: 16px;
  }
  .triage ul {
    margin: 0;
    padding-left: 1.1rem;
  }
  .chip {
    padding: 0.3rem 0.7rem;
    border: 1px solid var(--garis);
    border-radius: 999px;
    font-size: 0.92rem;
    background: var(--putih);
  }
  td.actions {
    white-space: nowrap;
  }
  @media (max-width: 720px) {
    .f,
    .f.list {
      grid-template-columns: 1fr;
      gap: 0.3rem;
    }
    .f dt {
      padding-top: 0;
    }
  }
</style>
