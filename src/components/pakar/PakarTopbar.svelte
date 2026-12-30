<script lang="ts">
  import type { UserProfile } from '../../../shared/types';
  import { getInitials } from '../../lib/adminOverview';
  import { webTheme } from '../../lib/theme.svelte';

  interface Props {
    user: UserProfile | null;
    title?: string;
    searchQuery: string;
    baruCount?: number;
    t1BaruCount?: number;
    onSearchChange: (value: string) => void;
    onOpenMobileMenu: () => void;
    onOpenChangePassword: () => void;
  }

  let {
    user,
    title = 'Ringkasan Pasien',
    searchQuery,
    baruCount = 0,
    t1BaruCount = 0,
    onSearchChange,
    onOpenMobileMenu,
    onOpenChangePassword,
  }: Props = $props();
  let showNotif = $state(false);

  const initials = $derived(getInitials(user?.nama?.replace(/^dr\.\s*/i, '')));
  const displayName = $derived(user?.nama ?? 'Dokter Pakar');
</script>

<header class="topbar">
  <div class="topbar-left">
    <button
      type="button"
      class="menu-btn"
      aria-label="Buka menu navigasi"
      onclick={onOpenMobileMenu}
    >
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 7H20M4 12H20M4 17H20" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </svg>
    </button>
    <h1 class="page-title">{title}</h1>
  </div>

  <div class="topbar-right">
    <label class="search-box">
      <svg class="search-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="9" cy="9" r="5.75" stroke="currentColor" stroke-width="1.7" />
        <path d="M13.5 13.5L17 17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
      </svg>
      <input
        type="search"
        value={searchQuery}
        placeholder="Cari nama pasien, keluhan, atau kode berbagi"
        aria-label="Cari nama pasien, keluhan, atau kode berbagi"
        oninput={(e) => onSearchChange(e.currentTarget.value)}
      />
    </label>

    <button
      type="button"
      class="icon-btn"
      aria-label="Ubah tema tampilan"
      title={webTheme.isDark ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
      onclick={() => webTheme.toggle()}
    >
      {#if webTheme.isDark}
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="10" r="3.6" stroke="currentColor" stroke-width="1.6" />
          <path
            d="M10 2.5V4.2M10 15.8V17.5M2.5 10H4.2M15.8 10H17.5M4.7 4.7L5.9 5.9M14.1 14.1L15.3 15.3M15.3 4.7L14.1 5.9M5.9 14.1L4.7 15.3"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
          />
        </svg>
      {:else}
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="M15.75 12.2A6.25 6.25 0 0 1 7.8 4.25a6.25 6.25 0 1 0 7.95 7.95Z"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linejoin="round"
          />
        </svg>
      {/if}
    </button>

    <button
      type="button"
      class="icon-btn"
      aria-label="Ubah kata sandi"
      title="Ubah kata sandi"
      onclick={onOpenChangePassword}
    >
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="5" y="11" width="14" height="9" rx="2.5" stroke="currentColor" stroke-width="1.75" />
        <path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
      </svg>
    </button>

    <div class="notif-wrap">
      <button
        type="button"
        class="icon-btn"
        aria-label="Info klinis"
        aria-expanded={showNotif}
        onclick={() => (showNotif = !showNotif)}
      >
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M15 17.5H5.5C6.75 16.25 7.25 14.5 7.25 12V10C7.25 7.38 9.38 5.25 12 5.25C14.62 5.25 16.75 7.38 16.75 10V12C16.75 14.5 17.25 16.25 18.5 17.5H15ZM15 17.5C15 19.16 13.66 20.5 12 20.5C10.34 20.5 9 19.16 9 17.5"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        {#if baruCount > 0}
          <span class="notif-dot" class:urgent={t1BaruCount > 0} aria-hidden="true"></span>
        {/if}
      </button>

      {#if showNotif}
        <div class="notif-popover" role="region" aria-label="Notifikasi ringkasan masuk">
          <div class="notif-head">
            <strong>Antrean Pasien Live</strong>
            <button type="button" class="notif-close" onclick={() => (showNotif = false)}>Tutup</button>
          </div>
          <p class="notif-empty">
            {#if t1BaruCount > 0}
              Prioritas tinggi: <strong>{t1BaruCount} kasus Gawat Darurat (IGD)</strong> dan total
              <strong>{baruCount} ringkasan baru</strong> menunggu tinjauan Anda.
            {:else if baruCount > 0}
              Terdapat <strong>{baruCount} ringkasan baru</strong> dari aplikasi Android pasien yang belum diberi catatan tindak lanjut.
            {:else}
              Semua ringkasan masuk sudah ditinjau. Daftar menyegarkan otomatis setiap 20 detik.
            {/if}
          </p>
        </div>
      {/if}
    </div>

    <div class="profile-chip" title={user?.email ?? ''}>
      <div class="avatar" aria-hidden="true">{initials}</div>
      <div class="profile-meta">
        <span class="profile-name">{displayName}</span>
        <span class="profile-role">Ahli Pakar</span>
      </div>
    </div>
  </div>
</header>

<style>
  .topbar {
    position: sticky;
    top: 0;
    z-index: 20;
    min-height: 70px;
    background: var(--screna-glass);
    backdrop-filter: saturate(1.6) blur(14px);
    border-bottom: 1px solid var(--screna-glass-border);
    padding: 0.7rem 2rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .topbar-left {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-width: 0;
  }

  .menu-btn {
    display: none;
    width: 38px;
    height: 38px;
    border-radius: 11px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
  }

  .menu-btn svg {
    width: 20px;
    height: 20px;
  }

  .page-title {
    margin: 0;
    font-size: 1.2rem;
    font-weight: 800;
    color: var(--screna-text);
    letter-spacing: -0.025em;
    white-space: nowrap;
  }

  .topbar-right {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }

  .search-box {
    position: relative;
    display: flex;
    align-items: center;
    width: 280px;
  }

  .search-icon {
    position: absolute;
    left: 0.85rem;
    width: 17px;
    height: 17px;
    color: var(--screna-text-secondary);
    pointer-events: none;
  }

  .search-box input {
    width: 100%;
    min-height: 38px;
    height: 38px;
    padding: 0.4rem 0.9rem 0.4rem 2.35rem;
    border: 1px solid var(--screna-border);
    border-radius: 999px;
    background: var(--screna-surface-2);
    color: var(--screna-text);
    font: 400 0.86rem/1.3 var(--screna-font);
  }

  .search-box input:focus {
    outline: none;
    background: var(--screna-surface);
    border-color: var(--screna-primary);
    box-shadow: var(--fokus);
  }

  .icon-btn {
    position: relative;
    width: 38px;
    height: 38px;
    border-radius: 999px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text-secondary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
  }

  .icon-btn:hover {
    background: var(--screna-accent-soft);
    color: var(--screna-primary);
    border-color: var(--screna-accent-border);
  }

  .icon-btn:active {
    transform: scale(0.96);
  }

  .icon-btn svg {
    width: 19px;
    height: 19px;
  }

  .notif-wrap {
    position: relative;
  }

  .notif-dot {
    position: absolute;
    top: 7px;
    right: 8px;
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: var(--screna-primary);
    border: 1.5px solid var(--screna-surface);
  }

  .notif-dot.urgent {
    background: var(--t1);
  }

  .notif-popover {
    position: absolute;
    right: 0;
    top: calc(100% + 10px);
    width: 310px;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 18px;
    padding: 0.95rem 1.05rem;
    box-shadow: var(--screna-shadow-md);
    z-index: 45;
  }

  .notif-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.45rem;
    font-size: 0.86rem;
    color: var(--screna-text);
  }

  .notif-close {
    border: none;
    background: none;
    color: var(--screna-primary);
    font: 600 0.78rem var(--screna-font);
    cursor: pointer;
    padding: 0;
  }

  .notif-empty {
    margin: 0;
    font-size: 0.82rem;
    line-height: 1.5;
    color: var(--screna-text-secondary);
  }

  .profile-chip {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    padding-left: 0.75rem;
    border-left: 1px solid var(--screna-border);
  }

  .avatar {
    width: 36px;
    height: 36px;
    border-radius: 999px;
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    font-size: 0.82rem;
    font-weight: 800;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .profile-meta {
    display: flex;
    flex-direction: column;
    line-height: 1.2;
    max-width: 175px;
  }

  .profile-name {
    font-size: 0.86rem;
    font-weight: 700;
    color: var(--screna-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .profile-role {
    font-size: 0.74rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
  }

  @media (max-width: 960px) {
    .topbar {
      padding: 0.7rem 1.25rem;
    }

    .menu-btn {
      display: inline-flex;
    }

    .search-box {
      width: 200px;
    }
  }

  @media (max-width: 680px) {
    .search-box,
    .profile-meta {
      display: none;
    }

    .profile-chip {
      padding-left: 0.45rem;
    }
  }
</style>
