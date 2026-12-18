<script lang="ts">
  import { onMount } from 'svelte';
  import type { PatientShareItem, SessionSummary } from '../../shared/api';
  import { api, errorMessage } from '../lib/api';
  import { formatDateTime, triageBadgeClass } from '../lib/format';
  import { go } from '../lib/router.svelte';

  let sessions = $state<SessionSummary[] | null>(null);
  let shares = $state<PatientShareItem[]>([]);
  let error = $state<string | null>(null);
  const now = Date.now();

  onMount(async () => {
    try {
      [sessions, shares] = await Promise.all([
        api.get<SessionSummary[]>('/api/screenings'),
        api.get<PatientShareItem[]>('/api/shares'),
      ]);
    } catch (e) {
      error = errorMessage(e);
    }
  });

  const dueChecks = $derived(
    (sessions ?? []).filter((s) => s.nextCheckAt && new Date(s.nextCheckAt).getTime() <= now && s.triageCode !== 'T1').slice(0, 3)
  );
  const notes = $derived(shares.filter((s) => s.doctorNote));
  const statusClass = (s: string) => (s === 'AKTIF' ? 'green' : s === 'DICABUT' ? 'red' : 'gray');
</script>

<div class="container stack">
  <div class="row between">
    <h1 style="margin:0">Riwayat skrining</h1>
    <button class="btn" onclick={() => go('/skrining')}>+ Skrining baru</button>
  </div>

  {#if error}
    <div class="alert danger">{error}</div>
  {:else if sessions === null}
    <div class="spinner"></div>
  {:else}
    {#each dueChecks as s (s.id)}
      <div class="alert warn row between">
        <span>⏰ Waktunya cek ulang keluhan <strong>{s.keluhanUtama}</strong> ({formatDateTime(s.createdAt)}). Apakah membaik?</span>
        <button class="btn sm" onclick={() => go('/skrining')}>Skrining ulang</button>
      </div>
    {/each}

    {#if notes.length}
      <section class="card flat stack tight">
        <h3>Catatan dari dokter</h3>
        {#each notes as n (n.id)}
          <div class="note">
            <div class="small muted">{n.doctorName ?? 'Dokter'} · {formatDateTime(n.doctorNoteAt)} · {n.keluhanUtama}</div>
            <p style="margin:.2rem 0 0">{n.doctorNote}</p>
          </div>
        {/each}
      </section>
    {/if}

    {#if sessions.length === 0}
      <div class="card center stack">
        <p class="muted" style="margin:0">Belum ada hasil skrining tersimpan.</p>
        <div><button class="btn" onclick={() => go('/skrining')}>Mulai skrining</button></div>
      </div>
    {:else}
      <div class="stack tight">
        {#each sessions as s (s.id)}
          <button class="choice session" onclick={() => go(`/riwayat/${s.id}`)}>
            <div class="row between" style="width:100%">
              <span class="title">{s.keluhanUtama}</span>
              <span class="badge {triageBadgeClass(s.triageCode)}">{s.triageCode} · {s.triageName}</span>
            </div>
            <span class="small muted">
              {formatDateTime(s.createdAt)} ·
              {#if s.isRedFlag}<strong style="color:var(--danger)">Tanda bahaya</strong>
              {:else}{s.dugaanUtamaNama ?? 'Tidak teridentifikasi spesifik'}{/if}
              {#if s.activeShares}· dibagikan ke {s.activeShares} dokter{/if}
            </span>
          </button>
        {/each}
      </div>
    {/if}

    {#if shares.length}
      <section class="card flat">
        <h3>Riwayat berbagi hasil</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Keluhan</th><th>Dokter</th><th>Status</th><th>Berlaku s.d.</th><th>Dibuka</th></tr></thead>
            <tbody>
              {#each shares as sh (sh.id)}
                <tr>
                  <td><a href="#/riwayat/{sh.sessionId}">{sh.keluhanUtama}</a></td>
                  <td>{sh.doctorName ?? 'Melalui kode'}</td>
                  <td><span class="badge {statusClass(sh.status)}">{sh.status}</span></td>
                  <td>{formatDateTime(sh.expiresAt)}</td>
                  <td>{sh.openCount}×</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </section>
    {/if}
  {/if}
</div>

<style>
  .session .title {
    font-size: 1rem;
  }
  .note {
    border-left: 4px solid var(--primary);
    padding-left: 0.75rem;
  }
</style>
