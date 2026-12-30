<script lang="ts">
  import { untrack } from 'svelte';
  import type { KbVersionDetail, TriageUpdateRequest } from '../../../shared/api';
  import type { TriageInfo } from '../../../shared/types';
  import Modal from '../Modal.svelte';
  import ListEditor from './ListEditor.svelte';
  import { api, errorMessage } from '../../lib/api';

  let {
    versi,
    triage,
    onclose,
    onsaved,
  }: { versi: number; triage: TriageInfo; onclose: () => void; onsaved: (d: KbVersionDetail) => void } = $props();

  const initial = untrack(() => $state.snapshot(triage));
  const isT1 = initial.code === 'T1';
  let name = $state(initial.name);
  let timeframe = $state(initial.timeframe);
  let recommendation = $state(initial.recommendation);
  let reminder = $state<string>(initial.reminderHours == null ? '' : String(initial.reminderHours));
  let dontList = $state<string[]>([...(initial.dontList ?? [])]);
  let error = $state<string | null>(null);
  let saving = $state(false);

  async function save(e: SubmitEvent) {
    e.preventDefault();
    saving = true;
    error = null;
    const body: TriageUpdateRequest = {
      name,
      timeframe,
      recommendation,
      reminderHours: isT1 || reminder.trim() === '' ? null : Number(reminder),
      dontList: dontList.map((x) => x.trim()).filter(Boolean),
    };
    try {
      onsaved(await api.put<KbVersionDetail>(`/api/kb-admin/versions/${versi}/triage/${initial.code}`, body));
    } catch (err) {
      error = errorMessage(err);
    } finally {
      saving = false;
    }
  }
</script>

<Modal title="Ubah {initial.name}" {onclose}>
  <form class="stack" onsubmit={save} style="--tc:{initial.colorHex}">
    <p class="small muted" style="margin:0">Tingkat dan warna penanganan tetap; yang bisa diubah adalah teks untuk pasien.</p>
    <div class="grid">
      <label class="field">Nama <input type="text" required bind:value={name} /></label>
      <label class="field">Kapan bertindak <input type="text" required bind:value={timeframe} /></label>
    </div>
    <label class="field">Rekomendasi <textarea required rows="3" bind:value={recommendation}></textarea></label>
    <label class="field" style="max-width:20rem">
      Pengingat cek ulang (jam)
      <span class="hint">{isT1 ? 'Gawat Darurat tidak memakai pengingat: pasien harus segera ke IGD' : 'kosongkan bila tanpa pengingat; 1-168'}</span>
      <input type="number" min="1" max="168" disabled={isT1} bind:value={reminder} />
    </label>
    <ListEditor bind:items={dontList} label="Hindari dulu" hint={isT1 ? 'minimal 1 butir untuk Gawat Darurat' : ''} />

    <div class="alert warn small">Menyimpan mengembalikan versi ke draf: uji regresi dan validasi pakar lain diulang.</div>
    {#if error}<div class="alert danger" role="alert">{error}</div>{/if}
    <div class="row">
      <button class="btn" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan tingkat triase'}</button>
      <button type="button" class="btn secondary" onclick={onclose}>Batal</button>
    </div>
  </form>
</Modal>
