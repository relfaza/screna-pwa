<script lang="ts">
  import { onMount } from 'svelte';
  import type { DoctorShareView, ShareInfo } from '../../shared/api';
  import ResultView from '../components/ResultView.svelte';
  import { api, errorMessage } from '../lib/api';
  import { loadKb } from '../lib/kb.svelte';
  import { formatDateTime } from '../lib/format';

  let { params }: { params: Record<string, string> } = $props();

  let view = $state<DoctorShareView | null>(null);
  let error = $state<string | null>(null);
  let note = $state('');
  let noteMsg = $state<{ kind: 'ok' | 'danger'; text: string } | null>(null);
  let saving = $state(false);

  onMount(async () => {
    try {
      const [v] = await Promise.all([
        api.get<DoctorShareView>(`/api/doctor/shares/${encodeURIComponent(params.token)}`),
        loadKb(),
      ]);
      view = v;
      note = v.share.doctorNote ?? '';
    } catch (e) {
      error = errorMessage(e);
    }
  });

  async function saveNote(e: SubmitEvent) {
    e.preventDefault();
    if (!view) return;
    saving = true;
    noteMsg = null;
    try {
      const share = await api.post<ShareInfo>(`/api/doctor/shares/${encodeURIComponent(params.token)}/note`, {
        catatan: note,
      });
      view.share = share;
      noteMsg = { kind: 'ok', text: 'Catatan terkirim ke pasien.' };
    } catch (err) {
      noteMsg = { kind: 'danger', text: errorMessage(err) };
    } finally {
      saving = false;
    }
  }
</script>

<div class="container narrow stack">
  <a href="#/pakar/dasbor" class="small">&larr; Kembali ke Dashboard Pakar</a>
  {#if error}
    <div class="alert danger">{error}</div>
  {:else if !view}
    <div class="spinner"></div>
  {:else}
    <div class="card flat stack tight">
      <div class="row between">
        <h1 style="margin:0">{view.patient.nama}{#if view.patient.usia !== null}<span class="muted">&nbsp;· {view.patient.usia} thn</span>{/if}</h1>
        <span class="badge green">{view.share.status}</span>
      </div>
      <p class="small muted" style="margin:0">
        {view.summary.keluhanUtama} · skrining {formatDateTime(view.summary.createdAt)} · akses berlaku s.d.
        {formatDateTime(view.share.expiresAt)} · dibuka {view.share.openCount}×
      </p>
      <div class="row small" style="gap:.4rem">
        <span class="chip">Jawaban: {view.share.options.jawaban ? 'dibagikan' : 'tidak dibagikan'}</span>
        <span class="chip">Jejak aturan: {view.share.options.jejakAturan ? 'dibagikan' : 'tidak dibagikan'}</span>
        <span class="chip">Konteks: {view.share.options.konteks ? 'dibagikan' : 'tidak dibagikan'}</span>
      </div>
    </div>

    <ResultView
      result={view.result}
      answers={view.answers}
      contextHidden={!view.share.options.konteks}
      audience="dokter"
    />

    <form class="card stack" onsubmit={saveNote}>
      <h2>Catatan untuk pasien</h2>
      <p class="small muted" style="margin:0">Catatan akan terlihat oleh pasien di riwayatnya. Hindari diagnosis definitif tanpa pemeriksaan langsung.</p>
      <textarea bind:value={note} maxlength="2000" placeholder="Contoh: Silakan datang ke Puskesmas besok pagi untuk pemeriksaan fisik."></textarea>
      {#if noteMsg}<div class="alert {noteMsg.kind}">{noteMsg.text}</div>{/if}
      <div><button class="btn" disabled={saving || note.trim().length < 2}>{saving ? 'Mengirim…' : 'Kirim catatan'}</button></div>
    </form>
  {/if}
</div>
