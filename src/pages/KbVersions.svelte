<script lang="ts">
  import { onMount } from 'svelte';
  import type { KbVersionMeta } from '../../shared/api';
  import { api, errorMessage } from '../lib/api';
  import { formatDateTime } from '../lib/format';
  import { session } from '../lib/session.svelte';
  import { go } from '../lib/router.svelte';
  import { STATUS_LABEL } from '../lib/kbLabels';

  let versions = $state<KbVersionMeta[] | null>(null);
  let error = $state<string | null>(null);
  let catatan = $state('');
  let creating = $state(false);

  // Draf isi klinis hanya dibuat pakar (dokter terverifikasi); admin hanya mempublikasikan.
  const isPakar = $derived(session.user?.peran === 'dokter');
  const isAdmin = $derived(session.user?.peran === 'admin');
  const openDraft = $derived((versions ?? []).find((v) => v.status === 'DRAFT' || v.status === 'VALIDATED') ?? null);
  const hasOpenDraft = $derived(openDraft !== null);
  const published = $derived((versions ?? []).find((v) => v.status === 'PUBLISHED') ?? null);

  /** Satu kalimat tentang langkah berikutnya untuk peran yang sedang masuk. */
  const nextStep = $derived.by(() => {
    const d = openDraft;
    if (!d) return isPakar ? 'Tidak ada draf terbuka. Buat draf baru untuk mengusulkan perubahan.' : 'Tidak ada draf yang menunggu.';
    if (d.status === 'VALIDATED') return isAdmin ? 'Draf sudah divalidasi dan siap Anda terbitkan.' : 'Draf sudah divalidasi, menunggu admin menerbitkan.';
    if (!d.ujiRegresiLulus) return 'Draf sedang disusun. Uji regresi belum lulus.';
    return 'Uji regresi lulus. Menunggu validasi oleh pakar yang tidak mengubah draf.';
  });

  async function load() {
    try {
      versions = await api.get<KbVersionMeta[]>('/api/kb-admin/versions');
    } catch (e) {
      error = errorMessage(e);
    }
  }
  onMount(load);

  async function createDraft(e: SubmitEvent) {
    e.preventDefault();
    creating = true;
    error = null;
    try {
      const v = await api.post<KbVersionMeta>('/api/kb-admin/versions', { catatan });
      go(`/kb/${v.versi}`);
    } catch (err) {
      error = errorMessage(err);
    } finally {
      creating = false;
    }
  }

  const statusClass: Record<string, string> = {
    DRAFT: 'gray',
    VALIDATED: 'amber',
    PUBLISHED: 'green',
    ARCHIVED: 'gray',
  };
</script>

<div class="container stack">
  <div class="stack tight">
    <h1 style="margin:0">Basis pengetahuan</h1>
    <p class="muted" style="margin:0">
      Pakar menyusun draf → uji regresi (sensitivitas tanda bahaya wajib 100%) → validasi oleh pakar lain → admin
      menerbitkan. Aplikasi Android mengunduh versi terbit secara otomatis.
    </p>
  </div>

  {#if versions}
    <div class="status-grid">
      <div class="card flat stat">
        <span class="label">Dipakai aplikasi sekarang</span>
        <span class="value">{published ? `v${published.versi}` : '—'}</span>
        {#if published}<span class="small muted">diterbitkan {formatDateTime(published.updatedAt)}</span>{/if}
      </div>
      <div class="card flat stat">
        <span class="label">Draf terbuka</span>
        {#if openDraft}
          <span class="value"><a href="#/kb/{openDraft.versi}">v{openDraft.versi}</a> <span class="badge {statusClass[openDraft.status]}">{STATUS_LABEL[openDraft.status]}</span></span>
        {:else}
          <span class="value">—</span>
        {/if}
        <span class="small">{nextStep}</span>
      </div>
    </div>
  {/if}

  {#if error}<div class="alert danger">{error}</div>{/if}

  {#if isPakar && versions && !hasOpenDraft}
    <form class="card row" onsubmit={createDraft}>
      <label class="field grow">
        Buat draf baru dari versi {published ? `v${published.versi}` : 'aktif'}
        <input type="text" bind:value={catatan} placeholder="Catatan perubahan (opsional)" />
      </label>
      <button class="btn" style="align-self:flex-end" disabled={creating}>{creating ? 'Membuat…' : 'Buat draf'}</button>
    </form>
  {/if}

  {#if versions === null && !error}
    <div class="spinner"></div>
  {:else if versions}
    <div class="card flat table-wrap">
      <table>
        <thead>
          <tr><th>Versi</th><th>Status</th><th>Aturan</th><th>Regresi</th><th>Validator</th><th>Diperbarui</th></tr>
        </thead>
        <tbody>
          {#each versions as v (v.versi)}
            <tr>
              <td><a href="#/kb/{v.versi}"><strong>v{v.versi}</strong></a><div class="small muted">{v.catatan ?? ''}</div></td>
              <td><span class="badge {statusClass[v.status]}">{STATUS_LABEL[v.status]}</span></td>
              <td>{v.jumlahAturan}</td>
              <td class="small">
                {#if v.sensitivitasRedFlag === null}
                  <span class="muted">belum diuji</span>
                {:else}
                  <span class="badge {v.ujiRegresiLulus ? 'green' : 'red'}">{v.ujiRegresiLulus ? 'Lulus' : 'Gagal'}</span><br />
                  tanda bahaya {v.sensitivitasRedFlag}% · triase {v.akurasiTriase}%
                {/if}
              </td>
              <td class="small">{v.divalidasiDokter ?? '-'}</td>
              <td class="small">{formatDateTime(v.updatedAt)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<style>
  .status-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 0.9rem;
  }
  .status-grid .value a {
    text-decoration: none;
  }
</style>
