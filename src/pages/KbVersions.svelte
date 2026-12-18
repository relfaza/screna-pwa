<script lang="ts">
  import { onMount } from 'svelte';
  import type { KbVersionMeta } from '../../shared/api';
  import { api, errorMessage } from '../lib/api';
  import { formatDateTime } from '../lib/format';
  import { session } from '../lib/session.svelte';
  import { go } from '../lib/router.svelte';

  let versions = $state<KbVersionMeta[] | null>(null);
  let error = $state<string | null>(null);
  let catatan = $state('');
  let creating = $state(false);

  const isAdmin = $derived(session.user?.peran === 'admin');
  const hasOpenDraft = $derived((versions ?? []).some((v) => v.status === 'DRAFT' || v.status === 'VALIDATED'));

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
  <div>
    <h1>Basis pengetahuan</h1>
    <p class="muted" style="margin:0">
      Alur keselamatan: <strong>Draf</strong> → uji regresi (13 test case + 36 vinyet klinis, sensitivitas red flag wajib
      100%) → <strong>validasi dokter</strong> → <strong>publikasi admin</strong>. Versi lama diarsipkan otomatis.
    </p>
  </div>

  {#if error}<div class="alert danger">{error}</div>{/if}

  {#if isAdmin && versions && !hasOpenDraft}
    <form class="card row" onsubmit={createDraft}>
      <label class="field grow">
        Buat draf baru dari versi aktif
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
              <td><span class="badge {statusClass[v.status]}">{v.status}</span></td>
              <td>{v.jumlahAturan}</td>
              <td class="small">
                {#if v.sensitivitasRedFlag === null}
                  <span class="muted">belum diuji</span>
                {:else}
                  <span class="badge {v.ujiRegresiLulus ? 'green' : 'red'}">{v.ujiRegresiLulus ? 'LULUS' : 'GAGAL'}</span><br />
                  RF {v.sensitivitasRedFlag}% · triase {v.akurasiTriase}%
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
