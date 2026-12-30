<script lang="ts">
  import type { UserProfile } from '../../../shared/types';
  import BrandLogo from '../BrandLogo.svelte';

  export type PakarSection = 'ringkasan' | 'detail' | 'playground';

  interface Props {
    active: PakarSection;
    user: UserProfile | null;
    hasSelectedSummary?: boolean;
    hasOpenDraft?: boolean;
    baruCount?: number;
    t1BaruCount?: number;
    loggingOut?: boolean;
    mobileOpen?: boolean;
    onSelect: (section: PakarSection) => void;
    onLogout: () => void;
    onCloseMobile?: () => void;
  }

  let {
    active,
    user,
    hasSelectedSummary = false,
    hasOpenDraft = false,
    baruCount = 0,
    t1BaruCount = 0,
    loggingOut = false,
    mobileOpen = false,
    onSelect,
    onLogout,
    onCloseMobile,
  }: Props = $props();

  const items: Array<{ id: PakarSection; label: string }> = [
    { id: 'ringkasan', label: 'Ringkasan Pasien' },
    { id: 'detail', label: 'Detail Skrining' },
    { id: 'playground', label: 'Playground Skrining' },
  ];

  function handleSelect(id: PakarSection) {
    onSelect(id);
    onCloseMobile?.();
  }
</script>

{#if mobileOpen}
  <button
    type="button"
    class="mobile-backdrop"
    aria-label="Tutup menu navigasi"
    onclick={() => onCloseMobile?.()}
  ></button>
{/if}

<aside class="sidebar" class:open={mobileOpen} aria-label="Navigasi Panel Pakar Klinis Screna">
  <div class="sidebar-top">
    <div class="brand-head">
      <div class="brand-mark" aria-hidden="true">
        <BrandLogo size={38} />
      </div>
      <div class="brand-copy">
        <span class="brand-name">Screna</span>
        <span class="brand-sub">Panel Ahli Pakar</span>
      </div>
    </div>

    <nav class="nav-list" aria-label="Menu Dashboard Pakar">
      {#each items as item (item.id)}
        <button
          type="button"
          class="nav-item"
          class:active={active === item.id}
          aria-current={active === item.id ? 'page' : undefined}
          onclick={() => handleSelect(item.id)}
        >
          <span class="nav-icon" aria-hidden="true">
            {#if item.id === 'ringkasan'}
              <svg viewBox="0 0 24 24" fill="none">
                <path
                  d="M4 7.5C4 6.12 5.12 5 6.5 5H17.5C18.88 5 20 6.12 20 7.5V16.5C20 17.88 18.88 19 17.5 19H6.5C5.12 19 4 17.88 4 16.5V7.5Z"
                  stroke="currentColor"
                  stroke-width="1.8"
                />
                <path
                  d="M4.5 13H8.5L10 15.25H14L15.5 13H19.5"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            {:else if item.id === 'detail'}
              <svg viewBox="0 0 24 24" fill="none">
                <path
                  d="M7 4.5H14.5L18.5 8.5V19.5H7C5.9 19.5 5 18.6 5 17.5V6.5C5 5.4 5.9 4.5 7 4.5Z"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linejoin="round"
                />
                <path d="M14 4.5V9H18.5" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
                <path d="M8.5 12.75H15M8.5 15.75H13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              </svg>
            {:else}
              <svg viewBox="0 0 24 24" fill="none">
                <path
                  d="M4.5 6.5H19.5M4.5 12H14.5M4.5 17.5H11.5"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                />
                <circle cx="17.5" cy="15.5" r="3.2" stroke="currentColor" stroke-width="1.8" />
                <path d="M17.5 14.1V15.5L18.5 16.3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              </svg>
            {/if}
          </span>
          <span class="nav-label">{item.label}</span>
          {#if item.id === 'ringkasan' && baruCount > 0}
            <span class="nav-badge" class:urgent={t1BaruCount > 0} title={t1BaruCount > 0 ? `${t1BaruCount} kasus gawat darurat belum ditinjau` : `${baruCount} ringkasan baru`}>
              {baruCount}
            </span>
          {:else if item.id === 'detail' && hasSelectedSummary}
            <span class="nav-dot" title="Ringkasan terpilih"></span>
          {:else if item.id === 'playground' && hasOpenDraft}
            <span class="nav-dot" title="Ada draf terbuka"></span>
          {/if}
        </button>
      {/each}
    </nav>
  </div>

  <div class="sidebar-bottom">
    <div class="verified-card" role="note" aria-label="Status verifikasi dokter">
      <div class="verified-head">
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="M10 2.5L16.25 5V9.8C16.25 13.65 13.63 16.96 10 18C6.37 16.96 3.75 13.65 3.75 9.8V5L10 2.5Z"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linejoin="round"
          />
          <path
            d="M7.25 10.25L9.2 12.2L13 8.2"
            stroke="currentColor"
            stroke-width="1.65"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        <strong>Dokter Terverifikasi</strong>
      </div>
      <p class="str-line">STR {user?.nomorStr ?? '-'}</p>
    </div>

    <button type="button" class="logout-btn" onclick={onLogout} disabled={loggingOut}>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M15 4.5H7.25C6.01 4.5 5 5.51 5 6.75V17.25C5 18.49 6.01 19.5 7.25 19.5H15"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
        />
        <path
          d="M10.5 12H20M20 12L16.75 8.75M20 12L16.75 15.25"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      <span>{loggingOut ? 'Keluar...' : 'Keluar'}</span>
    </button>
  </div>
</aside>

<style>
  .mobile-backdrop {
    display: none;
  }

  .sidebar {
    width: 268px;
    flex-shrink: 0;
    background: var(--screna-surface);
    border-right: 1px solid var(--screna-border);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-height: 100vh;
    position: sticky;
    top: 0;
    height: 100vh;
    overflow-y: auto;
    padding: 1.35rem 1rem 1.25rem;
    z-index: 30;
  }

  .sidebar-top {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
  }

  .brand-head {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.2rem 0.5rem;
  }

  .brand-mark {
    width: 38px;
    height: 38px;
    border-radius: 11px;
    display: grid;
    place-items: center;
    flex-shrink: 0;
    box-shadow: 0 6px 14px rgba(14, 165, 233, 0.24);
  }

  .brand-copy {
    display: flex;
    flex-direction: column;
    gap: 0.12rem;
  }

  .brand-name {
    font-size: 1.2rem;
    font-weight: 800;
    letter-spacing: -0.025em;
    color: var(--screna-text);
    line-height: 1.1;
  }

  .brand-sub {
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
    line-height: 1.2;
  }

  .nav-list {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .nav-item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.72rem 0.9rem;
    border: none;
    border-radius: 13px;
    background: transparent;
    color: var(--screna-text-secondary);
    font: 600 0.9rem/1.25 var(--screna-font);
    text-align: left;
    cursor: pointer;
    transition: background-color 0.15s ease, color 0.15s ease, transform 0.12s ease;
  }

  .nav-item:hover {
    background: var(--screna-surface-2);
    color: var(--screna-text);
  }

  .nav-item:active {
    transform: scale(0.985);
  }

  .nav-item.active {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    font-weight: 700;
  }

  .nav-icon {
    width: 20px;
    height: 20px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .nav-icon svg {
    width: 20px;
    height: 20px;
  }

  .nav-label {
    flex: 1;
  }

  .nav-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: var(--screna-primary);
    flex-shrink: 0;
  }

  .nav-badge {
    min-width: 22px;
    height: 22px;
    padding: 0 0.42rem;
    border-radius: 999px;
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    font-size: 0.72rem;
    font-weight: 800;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .nav-badge.urgent {
    background: var(--t1-latar);
    color: var(--t1-teks);
    border: 1px solid var(--t1-garis);
  }

  .sidebar-bottom {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    padding-top: 1.25rem;
    border-top: 1px solid var(--screna-border);
  }

  .verified-card {
    background: var(--screna-accent-soft);
    border: 1px solid var(--screna-accent-border);
    border-radius: 15px;
    padding: 0.85rem 0.9rem;
  }

  .verified-head {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    color: var(--nila-gelap);
    font-size: 0.8rem;
    margin-bottom: 0.3rem;
  }

  .verified-head svg {
    width: 17px;
    height: 17px;
    flex-shrink: 0;
  }

  .str-line {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
    word-break: break-all;
  }

  .logout-btn {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.55rem;
    padding: 0.7rem 0.9rem;
    border-radius: 999px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--t1-teks);
    font: 600 0.88rem/1 var(--screna-font);
    cursor: pointer;
    transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
  }

  .logout-btn:hover:not(:disabled) {
    background: var(--t1-latar);
    border-color: var(--t1-garis);
  }

  .logout-btn:active:not(:disabled) {
    transform: scale(0.98);
  }

  .logout-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .logout-btn svg {
    width: 18px;
    height: 18px;
  }

  @media (max-width: 960px) {
    .mobile-backdrop {
      display: block;
      position: fixed;
      inset: 0;
      border: none;
      background: rgba(15, 23, 42, 0.42);
      backdrop-filter: blur(4px);
      z-index: 35;
      cursor: pointer;
    }

    .sidebar {
      position: fixed;
      left: 0;
      top: 0;
      bottom: 0;
      transform: translateX(-100%);
      transition: transform 0.2s ease;
      z-index: 40;
      box-shadow: 0 20px 50px rgba(15, 23, 42, 0.24);
    }

    .sidebar.open {
      transform: translateX(0);
    }
  }
</style>
