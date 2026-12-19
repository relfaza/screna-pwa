<script lang="ts">
  import type { Snippet } from 'svelte';
  import { onMount } from 'svelte';

  let {
    title,
    onclose,
    children,
    wide = false,
  }: { title: string; onclose: () => void; children: Snippet; wide?: boolean } = $props();

  let dialog: HTMLDivElement;
  const titleId = `modal-${Math.random().toString(36).slice(2, 8)}`;

  onMount(() => {
    const previous = document.activeElement as HTMLElement | null;
    (dialog.querySelector<HTMLElement>('form input, form textarea, form select') ?? dialog.querySelector<HTMLElement>('button'))?.focus();
    return () => previous?.focus();
  });
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<div class="modal-backdrop" role="presentation">
  <div class={['modal', 'stack', { wide }]} role="dialog" aria-modal="true" aria-labelledby={titleId} bind:this={dialog}>
    <div class="row between head">
      <h2 id={titleId}>{title}</h2>
      <button type="button" class="btn ghost sm" onclick={onclose}>Tutup</button>
    </div>
    {@render children()}
  </div>
</div>

<style>
  .head h2 {
    margin: 0;
    font-size: 1.3rem;
  }
  .wide {
    max-width: 920px;
  }
</style>
