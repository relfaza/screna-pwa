<script lang="ts">
  import { onMount } from 'svelte';
  import type { DoctorListItem, SessionDetail, ShareInfo } from '../../shared/api';
  import ResultView from '../components/ResultView.svelte';
  import { api, errorMessage } from '../lib/api';
  import { loadKb } from '../lib/kb.svelte';
  import { formatDateTime } from '../lib/format';
  import { go } from '../lib/router.svelte';

  let { params }: { params: Record<string, string> } = $props();

  let detail = $state<SessionDetail | null>(null);
  let doctors = $state<DoctorListItem[]>([]);
  let error = $state<string | null>(null);

  // Formulir berbagi
  let doctorId = $state<string>('');
  let durasiHari = $state<1 | 3 | 7>(3);
  let optJawaban = $state(true);
  let optJejak = $state(true);
  let optKonteks = $state(true);
  let consent = $state(false);
  let sharing = $state(false);
  let shareError = $state<string | null>(null);
  let created = $state<ShareInfo | null>(null);
  let copied = $state(false);

  async function load() {
    try {
      const [d, docs] = await Promise.all([
        api.get<SessionDetail>(`/api/screenings/${params.id}`),
        api.get<DoctorListItem[]>('/api/doctors'),
        loadKb(),
      ]);
      detail = d;
      doctors = docs;
    } catch (e) {
      error = errorMessage(e);
    }
  }

  onMount(load);

  async function share(e: SubmitEvent) {
    e.preventDefault();
    if (!detail) return;
    sharing = true;
    shareError = null;
    try {
      created = await api.post<ShareInfo>('/api/shares', {
        sessionId: detail.summary.id,
        doctorId: doctorId ? Number(doctorId) : null,
        options: { jawaban: optJawaban, jejakAturan: optJejak, konteks: optKonteks },
        durasiHari,
        consent,
      });
      consent = false;
      await load();
    } catch (err) {
      shareError = errorMessage(err);
    } finally {
      sharing = false;
    }
  }

  async function revoke(id: number) {
    if (!confirm('Cabut akses dokter ke hasil ini? Dokter tidak akan bisa membukanya lagi.')) return;
    try {
      await api.post(`/api/shares/${id}/revoke`);
      await load();
    } catch (e) {
      alert(errorMessage(e));
    }
  }

  async function remove() {
    if (!confirm('Hapus permanen hasil skrining ini beserta jawaban, jejak penalaran, dan semua tautan berbaginya?')) return;
    try {
      await api.del(`/api/screenings/${params.id}`);
      go('/riwayat');
    } catch (e) {
      alert(errorMessage(e));
    }
  }

  async function copyToken(token: string) {
    try {
      await navigator.clipboard.writeText(token);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      copied = false;
    }
  }

  const statusClass = (s: string) => (s === 'AKTIF' ? 'green' : s === 'DICABUT' ? 'red' : 'gray');
</script>

<div class="container narrow stack">
  <a href="#/riwayat" class="small">← Kembali ke riwayat</a>
  {#if error}
    <div class="alert danger">{error}</div>
  {:else if !detail}
    <div class="spinner"></div>
  {:else}
    <div>
      <h1 style="margin-bottom:.2rem">{detail.summary.keluhanUtama}</h1>
      <p class="muted small" style="margin:0">
        {formatDateTime(detail.summary.createdAt)} · selesai dalam {detail.durationSeconds} detik
        {#if detail.summary.nextCheckAt}· cek ulang {formatDateTime(detail.summary.nextCheckAt)}{/if}
      </p>
    </div>

    <ResultView result={detail.result} answers={detail.answers} />

    <section class="card stack" id="bagikan">
      <h2>Bagikan ke dokter</h2>
      <p class="small muted" style="margin:0">
        Dokter hanya dapat melihat data yang Anda izinkan, selama durasi yang Anda pilih. Akses dapat dicabut kapan saja.
      </p>
      <form class="stack" onsubmit={share}>
        <label class="field">
          Dokter tujuan
          <select bind:value={doctorId}>
            <option value="">Tanpa dokter tertentu — berikan kode secara langsung</option>
            {#each doctors as d (d.id)}
              <option value={String(d.id)}>{d.nama} · {d.spesialisasi} · {d.instansi}</option>
            {/each}
          </select>
        </label>
        <fieldset class="plain">
          <legend class="small"><strong>Durasi akses</strong></legend>
          <div class="row">
            {#each [1, 3, 7] as n (n)}
              <label class="check"><input type="radio" name="durasi" value={n} bind:group={durasiHari} /> {n} hari</label>
            {/each}
          </div>
        </fieldset>
        <fieldset class="plain">
          <legend class="small"><strong>Data yang dibagikan</strong> <span class="muted">(triase & dugaan selalu dibagikan)</span></legend>
          <label class="check"><input type="checkbox" bind:checked={optJawaban} /> Jawaban per pertanyaan</label>
          <label class="check"><input type="checkbox" bind:checked={optJejak} /> Jejak aturan (alasan hasil)</label>
          <label class="check"><input type="checkbox" bind:checked={optKonteks} /> Konteks: durasi, kelompok rentan, tanda waspada</label>
        </fieldset>
        <label class="check">
          <input type="checkbox" bind:checked={consent} />
          <span>Saya memberikan persetujuan eksplisit untuk membagikan data kesehatan di atas kepada dokter yang dituju.</span>
        </label>
        {#if shareError}<div class="alert danger">{shareError}</div>{/if}
        <div><button class="btn" disabled={!consent || sharing}>{sharing ? 'Membagikan…' : 'Bagikan hasil'}</button></div>
      </form>

      {#if created}
        <div class="alert ok stack tight">
          <strong>Kode berbagi dibuat — berlaku hingga {formatDateTime(created.expiresAt)}</strong>
          <div class="row">
            <code class="token">{created.token}</code>
            <button class="btn sm secondary" onclick={() => copyToken(created!.token)}>{copied ? 'Tersalin ✓' : 'Salin'}</button>
          </div>
          <span class="small">Berikan kode ini kepada dokter Anda bila tidak memilih dokter tertentu.</span>
        </div>
      {/if}

      {#if detail.shares.length}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Dokter</th><th>Status</th><th>Berlaku s.d.</th><th>Dibuka</th><th></th></tr></thead>
            <tbody>
              {#each detail.shares as sh (sh.id)}
                <tr>
                  <td>
                    {sh.doctorName ?? 'Melalui kode'}
                    {#if sh.doctorNote}<div class="small note">💬 {sh.doctorNote}</div>{/if}
                  </td>
                  <td><span class="badge {statusClass(sh.status)}">{sh.status}</span></td>
                  <td class="small">{formatDateTime(sh.expiresAt)}</td>
                  <td class="small">{sh.openCount}×{#if sh.lastOpenedAt}<br />{formatDateTime(sh.lastOpenedAt)}{/if}</td>
                  <td>
                    {#if sh.status === 'AKTIF'}
                      <button class="btn sm secondary" onclick={() => revoke(sh.id)}>Cabut</button>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="card flat row between">
      <span class="small muted">Anda berhak menghapus data skrining ini kapan saja.</span>
      <button class="btn danger sm" onclick={remove}>Hapus data skrining</button>
    </section>
  {/if}
</div>

<style>
  fieldset.plain {
    border: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  fieldset.plain legend {
    margin-bottom: 0.4rem;
  }
  .token {
    font-size: 1rem;
    padding: 0.35rem 0.6rem;
    word-break: break-all;
  }
  .note {
    margin-top: 0.3rem;
    color: var(--primary-700);
  }
</style>
