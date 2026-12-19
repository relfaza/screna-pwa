<script lang="ts">
  import { untrack } from 'svelte';
  import type { ContextFactUpdateRequest, KbVersionDetail } from '../../../shared/api';
  import type { ContextFact } from '../../../shared/types';
  import Modal from '../Modal.svelte';
  import { api, errorMessage } from '../../lib/api';

  let {
    versi,
    fact,
    onclose,
    onsaved,
  }: { versi: number; fact: ContextFact; onclose: () => void; onsaved: (d: KbVersionDetail) => void } = $props();

  const initial = untrack(() => $state.snapshot(fact));
  const isNumber = initial.type === 'INTEGER';
  let label = $state(initial.label);
  let description = $state(initial.description ?? '');
  let chips = $state((initial.quickChips ?? []).map((c) => ({ label: c.label, value: String(c.value) })));
  let error = $state<string | null>(null);
  let saving = $state(false);

  async function save(e: SubmitEvent) {
    e.preventDefault();
    saving = true;
    error = null;
    const body: ContextFactUpdateRequest = { label, description };
    if (isNumber) body.quickChips = chips.map((c) => ({ label: c.label, value: Number(c.value) }));
    try {
      onsaved(await api.put<KbVersionDetail>(`/api/kb-admin/versions/${versi}/context-facts/${initial.code}`, body));
    } catch (err) {
      error = errorMessage(err);
    } finally {
      saving = false;
    }
  }
</script>

<Modal title="Ubah {initial.code} · {initial.label}" {onclose}>
  <form class="stack" onsubmit={save}>
    <label class="field">Label <input type="text" required bind:value={label} /></label>
    <label class="field">Penjelasan untuk pasien <span class="hint">opsional</span><textarea rows="3" bind:value={description}></textarea></label>

    {#if isNumber}
      <div class="stack tight">
        <strong>Pilihan cepat durasi</strong>
        <span class="small muted">
          Pasien memilih salah satu; nilai hari yang dikirim ke mesin harus jatuh di rentang ambang aturan F01 yang
          dimaksud (mis. pilihan "3–13 hari" bernilai antara 3 dan 13). Urutkan dari terkecil.
        </span>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Label yang dilihat pasien</th><th style="width:130px">Nilai (hari)</th><th></th></tr></thead>
            <tbody>
              {#each chips as c, i (i)}
                <tr>
                  <td><input type="text" required bind:value={c.label} aria-label="Label pilihan {i + 1}" /></td>
                  <td><input type="number" required min={initial.min ?? 0} max={initial.max ?? 365} bind:value={c.value} aria-label="Nilai pilihan {i + 1}" /></td>
                  <td><button type="button" class="btn ghost sm" disabled={chips.length <= 2} onclick={() => chips.splice(i, 1)}>Hapus</button></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <div>
          <button type="button" class="btn secondary sm" disabled={chips.length >= 6} onclick={() => chips.push({ label: '', value: '' })}>Tambah pilihan</button>
        </div>
      </div>
    {/if}

    <div class="alert warn small">Menyimpan mengembalikan versi ke draf: uji regresi dan validasi pakar lain diulang.</div>
    {#if error}<div class="alert danger" role="alert">{error}</div>{/if}
    <div class="row">
      <button class="btn" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan'}</button>
      <button type="button" class="btn secondary" onclick={onclose}>Batal</button>
    </div>
  </form>
</Modal>
