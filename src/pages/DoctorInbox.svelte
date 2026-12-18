<script lang="ts">
  import { onMount } from 'svelte';
  import type { DoctorInboxItem } from '../../shared/api';
  import { api, errorMessage } from '../lib/api';
  import { formatDateTime, triageBadgeClass } from '../lib/format';
  import { session } from '../lib/session.svelte';
  import { go } from '../lib/router.svelte';

  let items = $state<DoctorInboxItem[] | null>(null);
  let error = $state<string | null>(null);
  let token = $state('');

  const verified = $derived(session.user?.statusVerifikasi === 'VERIFIED');

  onMount(async () => {
    if (!verified) return;
    try {
      items = await api.get<DoctorInboxItem[]>('/api/doctor/inbox');
    } catch (e) {
      error = errorMessage(e);
    }
  });

  function openToken(e: SubmitEvent) {
    e.preventDefault();
    const t = token.trim();
    if (t) go(`/dokter/berbagi/${encodeURIComponent(t)}`);
  }

  const statusClass = (s: string) => (s === 'AKTIF' ? 'green' : s === 'DICABUT' ? 'red' : 'gray');
</script>

<div class="container stack">
  <h1 style="margin:0">Hasil skrining pasien</h1>

  {#if !verified}
    <div class="alert {session.user?.statusVerifikasi === 'REJECTED' ? 'danger' : 'warn'}">
      {#if session.user?.statusVerifikasi === 'REJECTED'}
        Verifikasi STR Anda ditolak admin. Hubungi admin Healio untuk memperbaiki data STR.
      {:else}
        Akun Anda sedang menunggu verifikasi STR oleh admin. Setelah terverifikasi, Anda dapat menerima hasil skrining
        pasien dan memvalidasi basis pengetahuan.
      {/if}
    </div>
  {:else}
    <form class="card row" onsubmit={openToken}>
      <label class="field grow">
        Buka dengan kode berbagi dari pasien
        <input type="text" placeholder="HLO-…" bind:value={token} autocomplete="off" />
      </label>
      <button class="btn" style="align-self:flex-end">Buka</button>
    </form>

    {#if error}
      <div class="alert danger">{error}</div>
    {:else if items === null}
      <div class="spinner"></div>
    {:else if items.length === 0}
      <div class="card center muted">Belum ada pasien yang membagikan hasil skrining kepada Anda.</div>
    {:else}
      <div class="card flat table-wrap">
        <table>
          <thead>
            <tr><th>Pasien</th><th>Keluhan</th><th>Triase</th><th>Dugaan</th><th>Dibagikan</th><th>Status</th></tr>
          </thead>
          <tbody>
            {#each items as it (it.shareId)}
              <tr>
                <td>
                  {#if it.status === 'AKTIF'}
                    <a href="#/dokter/berbagi/{encodeURIComponent(it.token)}"><strong>{it.patientName}</strong></a>
                  {:else}
                    <strong>{it.patientName}</strong>
                  {/if}{#if it.patientAge !== null}<span class="small muted">&nbsp;· {it.patientAge} thn</span>{/if}
                </td>
                <td>{it.keluhanUtama}</td>
                <td>
                  <span class="badge {triageBadgeClass(it.triageCode)}">{it.triageCode}</span>
                  {#if it.isRedFlag}<span class="badge red">red flag</span>{/if}
                </td>
                <td>{it.dugaanUtamaNama ?? '-'}</td>
                <td class="small">{formatDateTime(it.sharedAt)}<br /><span class="muted">s.d. {formatDateTime(it.expiresAt)}</span></td>
                <td>
                  <span class="badge {statusClass(it.status)}">{it.status}</span>
                  {#if it.hasNote}<span class="badge gray">ada catatan</span>{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {/if}
</div>
