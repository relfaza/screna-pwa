<script lang="ts">
  /** Editor daftar butir teks (edukasi, larangan). Urutan butir = urutan tampil di aplikasi. */
  let {
    items = $bindable(),
    label,
    hint = '',
    addLabel = 'Tambah butir',
  }: { items: string[]; label: string; hint?: string; addLabel?: string } = $props();

  function move(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
  }
</script>

<fieldset class="list">
  <legend>{label} {#if hint}<span class="hint">{hint}</span>{/if}</legend>
  {#each items as _, i (i)}
    <div class="item">
      <span class="n" aria-hidden="true">{i + 1}</span>
      <textarea rows="2" bind:value={items[i]} aria-label="{label} butir {i + 1}"></textarea>
      <div class="ctl">
        <button type="button" class="btn ghost sm" disabled={i === 0} onclick={() => move(i, -1)} aria-label="Naikkan butir {i + 1}">↑</button>
        <button type="button" class="btn ghost sm" disabled={i === items.length - 1} onclick={() => move(i, 1)} aria-label="Turunkan butir {i + 1}">↓</button>
        <button type="button" class="btn ghost sm" onclick={() => items.splice(i, 1)} aria-label="Hapus butir {i + 1}">Hapus</button>
      </div>
    </div>
  {:else}
    <p class="small muted" style="margin:0">Belum ada butir.</p>
  {/each}
  <div><button type="button" class="btn secondary sm" onclick={() => items.push('')}>{addLabel}</button></div>
</fieldset>

<style>
  .list {
    border: 1px solid var(--garis);
    border-radius: var(--r-ctrl);
    padding: 0.9rem 1rem 1rem;
    margin: 0;
    display: grid;
    gap: 0.6rem;
  }
  legend {
    font-weight: 700;
    padding: 0 0.35rem;
  }
  legend .hint {
    font-weight: 400;
    color: var(--abu);
    margin-left: 0.35rem;
  }
  .item {
    display: grid;
    grid-template-columns: 1.6rem 1fr auto;
    gap: 0.5rem;
    align-items: start;
  }
  .n {
    padding-top: 0.6rem;
    color: var(--abu);
    font-weight: 700;
    text-align: right;
  }
  textarea {
    min-height: 0;
  }
  .ctl {
    display: flex;
    gap: 0.1rem;
  }
  @media (max-width: 560px) {
    .item {
      grid-template-columns: 1fr;
    }
    .n {
      display: none;
    }
  }
</style>
