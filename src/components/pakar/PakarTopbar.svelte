<script lang="ts">
  import type { UserProfile } from '../../../shared/types';
  import { getInitials } from '../../lib/adminOverview';

  interface Props {
    user: UserProfile | null;
    searchQuery: string;
    onSearchChange: (value: string) => void;
    onOpenMobileMenu: () => void;
  }

  let { user, searchQuery, onSearchChange, onOpenMobileMenu }: Props = $props();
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
    <h1 class="page-title">Dashboard Pakar</h1>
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
        placeholder="Cari keluhan, triase, atau aturan..."
        aria-label="Cari keluhan, triase, atau aturan"
        oninput={(e) => onSearchChange(e.currentTarget.value)}
      />
    </label>

    <div class="notif-wrap">
      <button
        type="button"
        class="notif-btn"
        aria-label="Notifikasi pakar"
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
        <span class="notif-dot" aria-hidden="true"></span>
      </button>

      {#if showNotif}
        <div class="notif-popover" role="region" aria-label="Notifikasi ringkasan masuk">
          <div class="notif-head">
            <strong>Notifikasi Klinis</strong>
            <button type="button" class="notif-close" onclick={() => (showNotif = false)}>Tutup</button>
          </div>
          <p class="notif-empty">
            Terdapat ringkasan skrining baru berstatus <strong>T1 • Gawat Darurat</strong> dan <strong>T2</strong> yang menunggu tinjauan klinis Anda.
          </p>
        </div>
      {/if}
    </div>

    <div class="profile-chip" title={user?.email ?? ''}>
      <div class="avatar" aria-hidden="true">{initials}</div>
      <div class="profile-meta">
        <span class="profile-name">{displayName}</span>
        <span class="profile-role">Pakar</span>
      </div>
    </div>
  </div>
</header>

<style>
  .topbar {
    position: sticky;
    top: 0;
    z-index: 20;
    min-height: 72px;
    background: #ffffff;
    border-bottom: 1px solid #e4e9ef;
    padding: 0.75rem 2rem;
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
    border-radius: 9px;
    border: 1px solid #e4e9ef;
    background: #ffffff;
    color: #1f2933;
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
    font-size: 1.25rem;
    font-weight: 700;
    color: #1f2933;
    letter-spacing: -0.015em;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
    white-space: nowrap;
  }

  .topbar-right {
    display: flex;
    align-items: center;
    gap: 0.85rem;
  }

  .search-box {
    position: relative;
    display: flex;
    align-items: center;
    width: 310px;
  }

  .search-icon {
    position: absolute;
    left: 0.85rem;
    width: 17px;
    height: 17px;
    color: #7b8794;
    pointer-events: none;
  }

  .search-box input {
    width: 100%;
    min-height: 40px;
    height: 40px;
    padding: 0.45rem 0.9rem 0.45rem 2.4rem;
    border: 1px solid #dce3ea;
    border-radius: 10px;
    background: #f5f7fa;
    color: #1f2933;
    font: 400 0.88rem/1.3 var(--screna-font, 'Inter', 'Poppins', sans-serif);
    transition:
      background-color 0.15s ease,
      border-color 0.15s ease,
      box-shadow 0.15s ease;
  }

  .search-box input::placeholder {
    color: #7b8794;
  }

  .search-box input:focus {
    outline: none;
    background: #ffffff;
    border-color: #0e7c7b;
    box-shadow: 0 0 0 3px rgba(14, 124, 123, 0.14);
  }

  .notif-wrap {
    position: relative;
  }

  .notif-btn {
    position: relative;
    width: 40px;
    height: 40px;
    border-radius: 10px;
    border: 1px solid #e4e9ef;
    background: #ffffff;
    color: #52606d;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition:
      background-color 0.15s ease,
      color 0.15s ease,
      border-color 0.15s ease;
  }

  .notif-btn:hover {
    background: #f5f7fa;
    color: #0e7c7b;
    border-color: #c9e2e1;
  }

  .notif-btn svg {
    width: 20px;
    height: 20px;
  }

  .notif-dot {
    position: absolute;
    top: 8px;
    right: 9px;
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: #c62828;
    border: 1.5px solid #ffffff;
  }

  .notif-popover {
    position: absolute;
    right: 0;
    top: calc(100% + 8px);
    width: 300px;
    background: #ffffff;
    border: 1px solid #e4e9ef;
    border-radius: 12px;
    padding: 0.9rem 1rem;
    box-shadow: 0 14px 32px rgba(31, 41, 51, 0.12);
    z-index: 45;
  }

  .notif-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.45rem;
    font-size: 0.86rem;
    color: #1f2933;
  }

  .notif-close {
    border: none;
    background: none;
    color: #0e7c7b;
    font: 600 0.78rem var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
    padding: 0;
  }

  .notif-empty {
    margin: 0;
    font-size: 0.82rem;
    line-height: 1.48;
    color: #616e7c;
  }

  .profile-chip {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    padding-left: 0.85rem;
    border-left: 1px solid #e4e9ef;
  }

  .avatar {
    width: 38px;
    height: 38px;
    border-radius: 999px;
    background: #e6f4f3;
    color: #0e7c7b;
    font-size: 0.84rem;
    font-weight: 700;
    display: grid;
    place-items: center;
    flex-shrink: 0;
    letter-spacing: 0.02em;
  }

  .profile-meta {
    display: flex;
    flex-direction: column;
    line-height: 1.2;
    max-width: 185px;
  }

  .profile-name {
    font-size: 0.88rem;
    font-weight: 700;
    color: #1f2933;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .profile-role {
    font-size: 0.76rem;
    font-weight: 500;
    color: #616e7c;
  }

  @media (max-width: 960px) {
    .topbar {
      padding: 0.75rem 1.25rem;
    }

    .menu-btn {
      display: inline-flex;
    }

    .search-box {
      width: 220px;
    }
  }

  @media (max-width: 680px) {
    .search-box {
      display: none;
    }

    .profile-meta {
      display: none;
    }

    .profile-chip {
      padding-left: 0.45rem;
    }
  }
</style>
