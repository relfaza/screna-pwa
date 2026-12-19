<script lang="ts">
  import { TRIAGE_LEVELS, type TriageCode } from '../lib/triage';

  /** Tanpa `active`: ketiga tingkat ditampilkan setara (penjelasan). Dengan `active`: tingkat lain diredupkan. */
  let {
    active = null,
    compact = false,
    youLabel = 'Hasil Anda',
  }: { active?: string | null; compact?: boolean; youLabel?: string } = $props();
</script>

<ol class={['scale', { compact, focused: active !== null }]} aria-label="Tingkat triase Healio">
  {#each TRIAGE_LEVELS as t (t.code)}
    <li class={['lvl', t.code.toLowerCase(), { on: t.code === (active as TriageCode | null) }]} aria-current={t.code === active ? 'true' : undefined}>
      <span class="bar" aria-hidden="true"></span>
      <span class="code">{t.code}</span>
      <span class="txt">
        <strong>{t.name}</strong>
        {#if !compact}<span class="act">{t.action}</span>{/if}
      </span>
      {#if t.code === active}<span class="you">{youLabel}</span>{/if}
    </li>
  {/each}
</ol>

<style>
  .scale {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.5rem;
  }
  .lvl {
    --c: var(--t3);
    --ct: var(--t3-teks);
    --bg: var(--t3-latar);
    display: grid;
    grid-template-columns: 6px 2.6rem 1fr auto;
    align-items: center;
    gap: 0 0.85rem;
    padding: 0.85rem 1rem 0.85rem 0;
    background: var(--putih);
    border: 1px solid var(--garis-lembut);
    border-radius: var(--r-ctrl);
    overflow: hidden;
    transition:
      opacity 0.3s,
      background-color 0.3s;
  }
  .lvl.t1 {
    --c: var(--t1);
    --ct: var(--t1-teks);
    --bg: var(--t1-latar);
  }
  .lvl.t2 {
    --c: var(--t2);
    --ct: var(--t2-teks);
    --bg: var(--t2-latar);
  }
  .bar {
    align-self: stretch;
    margin: -0.85rem 0;
    background: var(--c);
  }
  .code {
    font: 800 1.15rem/1 var(--font-head);
    color: var(--ct);
    text-align: center;
  }
  .txt {
    display: flex;
    flex-direction: column;
    line-height: 1.35;
  }
  .act {
    color: var(--abu);
    font-size: 0.95rem;
  }
  .you {
    font-size: 0.82rem;
    font-weight: 700;
    color: var(--ct);
    background: var(--putih);
    border: 1.5px solid var(--c);
    border-radius: var(--r-kecil);
    padding: 0.15rem 0.5rem;
    white-space: nowrap;
  }
  .compact .lvl {
    padding-block: 0.55rem;
  }
  .compact .bar {
    margin-block: -0.55rem;
  }
  /* Tingkat lain diredupkan lewat warna, bukan opacity, agar teksnya tetap terbaca (kontras ≥ 4,5:1) */
  .focused .lvl:not(.on) {
    background: transparent;
    border-color: color-mix(in srgb, var(--garis) 70%, transparent);
  }
  .focused .lvl:not(.on) .bar {
    opacity: 0.35;
  }
  .focused .lvl:not(.on) .code,
  .focused .lvl:not(.on) strong {
    color: var(--abu);
    font-weight: 500;
  }
  .lvl.on {
    background: var(--bg);
    border-color: var(--c);
  }
  @media (max-width: 420px) {
    .lvl {
      grid-template-columns: 6px 2.2rem 1fr;
    }
    .you {
      grid-column: 3;
      justify-self: start;
      margin-top: 0.35rem;
    }
  }
</style>
