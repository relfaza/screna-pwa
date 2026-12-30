<script lang="ts">
  import type { UserProfile } from '../../../shared/types';
  import { getInitials } from '../../lib/adminOverview';
  import { webTheme } from '../../lib/theme.svelte';
  import type { AdminSection } from './AdminSidebar.svelte';

  interface Props {
    user: UserProfile | null;
    title: string;
    activeVersion?: number | null;
    showSearch?: boolean;
    searchQuery: string;
    searchPlaceholder?: string;
    pendingPakar?: number;
    pendingKbCount?: number;
    lockedAccounts?: number;
    onSearchChange: (value: string) => void;
    onOpenMobileMenu: () => void;
    onNavigate: (section: AdminSection) => void;
  }

  let {
    user,
    title,
    activeVersion = null,
    showSearch = false,
    searchQuery,
    searchPlaceholder = 'Cari data...',
    pendingPakar = 0,
    pendingKbCount = 0,
    lockedAccounts = 0,
    onSearchChange,
    onOpenMobileMenu,
    onNavigate,
  }: Props = $props();

  let showNotif = $state(false);

  const initials = $derived(getInitials(user?.nama));
  const displayName = $derived(user?.nama ?? 'Admin Sistem');
  const hasAlert = $derived(pendingPakar > 0 || pendingKbCount > 0 || lockedAccounts > 0);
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

    {#if activeVersion !== null}
      <span class="ver-pill" title="Basis pengetahuan aktif dan tersinkron ke aplikasi Android">
        <span class="ver-dot" aria-hidden="true"></span>
        <span>Versi {activeVersion} - Sinkron Android</span>
      </span>
    {/if}
  </div>

  <div class="topbar-right">
    {#if showSearch}
      <label class="search-box">
        <svg class="search-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="9" cy="9" r="5.75" stroke="currentColor" stroke-width="1.7" />
          <path d="M13.5 13.5L17 17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
        </svg>
        <input
          type="search"
          value={searchQuery}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          oninput={(e) => onSearchChange(e.currentTarget.value)}
        />
      </label>
    {/if}

    <div class="notif-wrap">
      <button
        type="button"
        class="glass-icon-btn"
        aria-label="Notifikasi kendali sistem"
        aria-expanded={showNotif}
        title="Antrean & status sistem"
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
        {#if hasAlert}
          <span class="notif-dot" aria-hidden="true"></span>
        {/if}
      </button>

      {#if showNotif}
        <div class="notif-popover" role="region" aria-label="Ringkasan antrean Admin">
          <div class="notif-head">
            <strong>Antrean &amp; Status Sistem</strong>
            <button type="button" class="notif-close" onclick={() => (showNotif = false)}>Tutup</button>
          </div>

          {#if !hasAlert}
            <p class="notif-body">
              Seluruh antrean verifikasi dokter dan persetujuan konten bersih. Sistem beroperasi normal.
            </p>
          {:else}
            <div class="notif-list">
              {#if pendingKbCount > 0}
                <div class="notif-item">
                  <span><strong>{pendingKbCount}</strong> pembaruan konten dokter siap ditinjau</span>
                  <button
                    type="button"
                    class="notif-action"
                    onclick={() => {
                      showNotif = false;
                      onNavigate('kb');
                    }}
                  >
                    Tinjau
                  </button>
                </div>
              {/if}
              {#if pendingPakar > 0}
                <div class="notif-item">
                  <span><strong>{pendingPakar}</strong> dokter menunggu verifikasi STR</span>
                  <button
                    type="button"
                    class="notif-action"
                    onclick={() => {
                      showNotif = false;
                      onNavigate('pengguna');
                    }}
                  >
                    Kelola
                  </button>
                </div>
              {/if}
              {#if lockedAccounts > 0}
                <div class="notif-item">
                  <span><strong>{lockedAccounts}</strong> akun sedang terkunci sementara</span>
                  <button
                    type="button"
                    class="notif-action"
                    onclick={() => {
                      showNotif = false;
                      onNavigate('audit');
                    }}
                  >
                    Periksa
                  </button>
                </div>
              {/if}
            </div>
          {/if}
        </div>
      {/if}
    </div>

    <button
      type="button"
      class="glass-icon-btn"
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
      class="profile-pill"
      title="Buka Profil Admin"
      onclick={() => onNavigate('profil')}
    >
      <div class="avatar" aria-hidden="true">{initials}</div>
      <div class="profile-meta">
        <span class="profile-name">{displayName}</span>
        <span class="profile-role">Administrator</span>
      </div>
    </button>
  </div>
</header>

<style>
  .topbar {
    position: sticky;
    top: 0;
    z-index: 20;
    min-height: 68px;
    background: var(--screna-glass);
    backdrop-filter: saturate(1.8) blur(20px);
    -webkit-backdrop-filter: saturate(1.8) blur(20px);
    border-bottom: 1px solid var(--screna-glass-border);
    padding: 0.65rem 2rem;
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
    border-radius: 12px;
    border: 1px solid var(--screna-glass-border);
    background: var(--screna-glass-strong);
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
    font-size: 1.18rem;
    font-weight: 800;
    color: var(--screna-text);
    letter-spacing: -0.025em;
    white-space: nowrap;
  }

  .ver-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.42rem;
    padding: 0.22rem 0.68rem;
    border-radius: 999px;
    background: var(--t3-latar);
    color: var(--t3-teks);
    border: 1px solid var(--t3-garis);
    font-size: 0.73rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .ver-dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: var(--t3);
    flex-shrink: 0;
  }

  .topbar-right {
    display: flex;
    align-items: center;
    gap: 0.55rem;
  }

  .search-box {
    position: relative;
    display: flex;
    align-items: center;
    width: 245px;
  }

  .search-icon {
    position: absolute;
    left: 0.85rem;
    width: 16px;
    height: 16px;
    color: var(--screna-text-secondary);
    pointer-events: none;
  }

  .search-box input {
    width: 100%;
    min-height: 38px;
    height: 38px;
    padding: 0.4rem 0.9rem 0.4rem 2.3rem;
    border: 1px solid var(--screna-glass-border);
    border-radius: 999px;
    background: var(--screna-glass-strong);
    color: var(--screna-text);
    font: 500 0.83rem/1.3 var(--screna-font);
    box-shadow: var(--screna-glass-specular);
  }

  .search-box input:focus {
    outline: none;
    border-color: var(--screna-primary);
    box-shadow: var(--fokus);
  }

  .glass-icon-btn {
    position: relative;
    width: 38px;
    height: 38px;
    border-radius: 999px;
    border: 1px solid var(--screna-glass-border);
    background: var(--screna-glass-strong);
    box-shadow: var(--screna-glass-specular);
    color: var(--screna-text-secondary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
  }

  .glass-icon-btn:hover {
    background: var(--screna-accent-soft);
    color: var(--screna-primary);
    border-color: var(--screna-accent-border);
  }

  .glass-icon-btn:active,
  .profile-pill:active {
    transform: scale(0.97);
  }

  .glass-icon-btn svg {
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
    background: var(--t2);
    border: 1.5px solid var(--screna-surface);
  }

  .notif-popover {
    position: absolute;
    right: 0;
    top: calc(100% + 10px);
    width: 325px;
    background: var(--screna-glass-strong);
    backdrop-filter: saturate(1.8) blur(22px);
    -webkit-backdrop-filter: saturate(1.8) blur(22px);
    border: 1px solid var(--screna-glass-border);
    box-shadow: var(--screna-glass-specular), var(--screna-shadow-md);
    border-radius: 20px;
    padding: 1rem 1.1rem;
    z-index: 45;
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  .notif-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.85rem;
    color: var(--screna-text);
  }

  .notif-close {
    border: none;
    background: none;
    color: var(--screna-primary);
    font: 700 0.78rem var(--screna-font);
    cursor: pointer;
    padding: 0;
  }

  .notif-body {
    margin: 0;
    font-size: 0.82rem;
    line-height: 1.5;
    color: var(--screna-text-secondary);
  }

  .notif-list {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .notif-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    padding: 0.62rem 0.75rem;
    border-radius: 13px;
    background: var(--screna-surface-2);
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
  }

  .notif-item strong {
    color: var(--screna-text);
  }

  .notif-action {
    flex-shrink: 0;
    border: none;
    border-radius: 999px;
    padding: 0.36rem 0.78rem;
    background: var(--screna-primary);
    color: #ffffff;
    font: 700 0.75rem/1 var(--screna-font);
    cursor: pointer;
  }

  .profile-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.24rem 0.85rem 0.24rem 0.28rem;
    border-radius: 999px;
    border: 1px solid var(--screna-glass-border);
    background: var(--screna-glass-strong);
    box-shadow: var(--screna-glass-specular);
    cursor: pointer;
    transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
  }

  .profile-pill:hover {
    background: var(--screna-accent-soft);
    border-color: var(--screna-accent-border);
  }

  .avatar {
    width: 32px;
    height: 32px;
    border-radius: 999px;
    background: var(--screna-primary);
    color: #ffffff;
    font-size: 0.78rem;
    font-weight: 800;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .profile-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    line-height: 1.18;
    max-width: 170px;
  }

  .profile-name {
    font-size: 0.82rem;
    font-weight: 700;
    color: var(--screna-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 160px;
  }

  .profile-role {
    font-size: 0.7rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
  }

  @media (max-width: 960px) {
    .topbar {
      padding: 0.65rem 1.25rem;
    }

    .menu-btn {
      display: inline-flex;
    }

    .search-box {
      width: 185px;
    }
  }

  @media (max-width: 680px) {
    .ver-pill,
    .search-box,
    .profile-meta {
      display: none;
    }

    .profile-pill {
      padding: 0.24rem;
    }
  }
</style>
