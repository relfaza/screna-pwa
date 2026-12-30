<script lang="ts">
  import BrandLogo from '../BrandLogo.svelte';

  export type AdminSection = 'ringkasan' | 'kb' | 'pengguna' | 'audit' | 'profil';

  interface Props {
    active: AdminSection;
    pendingPakar?: number;
    pendingKbCount?: number;
    loggingOut?: boolean;
    mobileOpen?: boolean;
    onSelect: (section: AdminSection) => void;
    onLogout: () => void;
    onCloseMobile?: () => void;
  }

  let {
    active,
    pendingPakar = 0,
    pendingKbCount = 0,
    loggingOut = false,
    mobileOpen = false,
    onSelect,
    onLogout,
    onCloseMobile,
  }: Props = $props();

  const items: Array<{ id: AdminSection; label: string }> = [
    { id: 'ringkasan', label: 'Ringkasan & Analitik' },
    { id: 'kb', label: 'Persetujuan Konten' },
    { id: 'pengguna', label: 'Dokter & Pengguna' },
    { id: 'audit', label: 'Log Audit & Keamanan' },
    { id: 'profil', label: 'Profil Admin' },
  ];

  function handleSelect(id: AdminSection) {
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

<aside class="sidebar" class:open={mobileOpen} aria-label="Navigasi Panel Admin Screna">
  <div class="sidebar-top">
    <div class="brand-head">
      <div class="brand-mark" aria-hidden="true">
        <BrandLogo size={38} />
      </div>
      <div class="brand-copy">
        <span class="brand-name">Screna</span>
        <span class="brand-sub">Portal Admin</span>
      </div>
    </div>

    <nav class="nav-list" aria-label="Menu Dashboard Admin">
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
                <rect x="4" y="4" width="7" height="7" rx="2" stroke="currentColor" stroke-width="1.8" />
                <rect x="13" y="4" width="7" height="5" rx="2" stroke="currentColor" stroke-width="1.8" />
                <rect x="13" y="11" width="7" height="9" rx="2" stroke="currentColor" stroke-width="1.8" />
                <rect x="4" y="13" width="7" height="7" rx="2" stroke="currentColor" stroke-width="1.8" />
              </svg>
            {:else if item.id === 'kb'}
              <svg viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 3.25L18.5 5.8V10.9C18.5 15.1 15.7 18.75 12 20C8.3 18.75 5.5 15.1 5.5 10.9V5.8L12 3.25Z"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linejoin="round"
                />
                <path
                  d="M9.1 11.9L11.1 13.9L15.1 9.9"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            {:else if item.id === 'pengguna'}
              <svg viewBox="0 0 24 24" fill="none">
                <circle cx="9.5" cy="8.25" r="3.2" stroke="currentColor" stroke-width="1.8" />
                <path
                  d="M3.75 19C3.75 16.05 6.3 13.9 9.5 13.9C12.7 13.9 15.25 16.05 15.25 19"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                />
                <circle cx="16.8" cy="9.4" r="2.2" stroke="currentColor" stroke-width="1.7" />
                <path
                  d="M16.8 14.1C18.9 14.1 20.5 15.5 20.5 17.6"
                  stroke="currentColor"
                  stroke-width="1.7"
                  stroke-linecap="round"
                />
              </svg>
            {:else if item.id === 'audit'}
              <svg viewBox="0 0 24 24" fill="none">
                <path
                  d="M7 4.5H14.5L18.5 8.5V19.5H7C5.9 19.5 5 18.6 5 17.5V6.5C5 5.4 5.9 4.5 7 4.5Z"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linejoin="round"
                />
                <path d="M14 4.5V9H18.5" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
                <path d="M8.5 12.5H15M8.5 15.75H13.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              </svg>
            {:else}
              <svg viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="8.5" r="3.6" stroke="currentColor" stroke-width="1.8" />
                <path
                  d="M5.25 19.25C5.25 15.8 8.27 13.5 12 13.5C15.73 13.5 18.75 15.8 18.75 19.25"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                />
              </svg>
            {/if}
          </span>
          <span class="nav-label">{item.label}</span>
          {#if item.id === 'kb' && pendingKbCount > 0}
            <span class="nav-badge ready" title="Pembaruan dokter menunggu keputusan Admin">
              {pendingKbCount}
            </span>
          {:else if item.id === 'pengguna' && pendingPakar > 0}
            <span class="nav-badge" title="Dokter menunggu verifikasi STR">
              {pendingPakar}
            </span>
          {/if}
        </button>
      {/each}
    </nav>
  </div>

  <div class="sidebar-bottom">
    <div class="role-card" role="note" aria-label="Tata Kelola dan Privasi Admin">
      <div class="role-head">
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
        <strong>Tata Kelola &amp; Privasi</strong>
      </div>
      <p>Seluruh analitik bersifat agregat anonim. Isi skrining individu pasien tetap dilindungi sesuai prinsip perlindungan data pribadi.</p>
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
    background: var(--screna-glass-strong);
    backdrop-filter: saturate(1.8) blur(20px);
    -webkit-backdrop-filter: saturate(1.8) blur(20px);
    border-right: 1px solid var(--screna-glass-border);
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
    border-radius: 12px;
    display: grid;
    place-items: center;
    flex-shrink: 0;
    box-shadow: 0 8px 18px rgba(14, 165, 233, 0.24);
  }

  .brand-copy {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
  }

  .brand-name {
    font-size: 1.2rem;
    font-weight: 800;
    letter-spacing: -0.025em;
    color: var(--screna-text);
    line-height: 1.1;
  }

  .brand-sub {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
    line-height: 1.2;
  }

  .nav-list {
    display: flex;
    flex-direction: column;
    gap: 0.28rem;
  }

  .nav-item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.72rem 0.9rem;
    border: 1px solid transparent;
    border-radius: 14px;
    background: transparent;
    color: var(--screna-text-secondary);
    font: 600 0.89rem/1.25 var(--screna-font);
    text-align: left;
    cursor: pointer;
    transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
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
    border-color: var(--screna-accent-border);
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
    white-space: nowrap;
  }

  .nav-badge {
    min-width: 22px;
    height: 22px;
    padding: 0 0.42rem;
    border-radius: 999px;
    background: var(--t2-latar);
    color: var(--t2-teks);
    border: 1px solid var(--t2-garis);
    font-size: 0.72rem;
    font-weight: 800;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .nav-badge.ready {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
    border-color: var(--screna-accent-border);
  }

  .sidebar-bottom {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    padding-top: 1.1rem;
    border-top: 1px solid var(--garis-lembut);
  }

  .role-card {
    background: var(--screna-accent-soft);
    border: 1px solid var(--screna-accent-border);
    border-radius: 16px;
    padding: 0.85rem 0.92rem;
  }

  .role-head {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    color: var(--nila-gelap);
    font-size: 0.79rem;
    margin-bottom: 0.28rem;
  }

  .role-head svg {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
  }

  .role-card p {
    margin: 0;
    font-size: 0.75rem;
    line-height: 1.46;
    color: var(--screna-text-secondary);
  }

  .logout-btn {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.52rem;
    padding: 0.68rem 0.9rem;
    border-radius: 999px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--t1-teks);
    font: 600 0.86rem/1 var(--screna-font);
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
    width: 17px;
    height: 17px;
  }

  @media (max-width: 960px) {
    .mobile-backdrop {
      display: block;
      position: fixed;
      inset: 0;
      border: none;
      background: rgba(15, 23, 42, 0.4);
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
