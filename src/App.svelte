<script lang="ts">
  import type { Component } from 'svelte';
  import type { UserRole } from '../shared/types';
  import { bootstrapSession } from './lib/api';
  import { clearAuth, homeFor, session } from './lib/session.svelte';
  import { go, matchRoute, router } from './lib/router.svelte';
  import { webTheme } from './lib/theme.svelte';
  import Profile from './pages/Profile.svelte';
  import DoctorShare from './pages/DoctorShare.svelte';
  import KbVersions from './pages/KbVersions.svelte';
  import KbVersion from './pages/KbVersion.svelte';
  import AdminLogin from './pages/AdminLogin.svelte';
  import AdminDashboard from './pages/AdminDashboard.svelte';
  import PakarForgotPassword from './pages/PakarForgotPassword.svelte';
  import PakarDashboard from './pages/PakarDashboard.svelte';
  import BrandLogo from './components/BrandLogo.svelte';

  interface RouteDef {
    pattern: string;
    component: Component<any>;
    /** undefined = publik; [] = cukup sudah masuk. */
    roles?: UserRole[];
    guestOnly?: boolean;
    standalone?: boolean;
    loginPath?: string;
  }

  // Portal web Screna khusus Admin & Ahli Pakar (K3: tanpa pendaftaran publik).
  const routes: RouteDef[] = [
    { pattern: '/', component: AdminLogin, standalone: true },
    { pattern: '/masuk', component: AdminLogin, standalone: true },
    { pattern: '/admin/login', component: AdminLogin, standalone: true },
    { pattern: '/pakar/login', component: AdminLogin, standalone: true },
    { pattern: '/pakar/lupa-sandi', component: PakarForgotPassword, standalone: true },
    { pattern: '/admin/dasbor', component: AdminDashboard, roles: ['admin'], standalone: true, loginPath: '/' },
    { pattern: '/admin', component: AdminDashboard, roles: ['admin'], standalone: true, loginPath: '/' },
    { pattern: '/pakar/dasbor', component: PakarDashboard, roles: ['dokter'], standalone: true, loginPath: '/' },
    { pattern: '/dokter', component: PakarDashboard, roles: ['dokter'], standalone: true, loginPath: '/' },
    { pattern: '/dokter/berbagi/:token', component: DoctorShare, roles: ['dokter'], loginPath: '/' },
    { pattern: '/kb', component: KbVersions, roles: ['admin', 'dokter'], loginPath: '/' },
    { pattern: '/kb/:v', component: KbVersion, roles: ['admin', 'dokter'], loginPath: '/' },
    { pattern: '/profil', component: Profile, roles: ['admin', 'dokter'], loginPath: '/' },
  ];

  webTheme.init();
  void bootstrapSession();

  const current = $derived.by(() => {
    for (const r of routes) {
      const params = matchRoute(r.pattern, router.path);
      if (params) return { route: r, params };
    }
    return null;
  });

  type Access = 'ok' | 'login' | 'forbidden' | 'redirect-home';
  const access = $derived.by((): Access => {
    if (!current) return 'ok';
    const { route } = current;
    if (route.guestOnly && session.user) return 'redirect-home';
    if (route.roles === undefined) return 'ok';
    if (!session.user) return 'login';
    if (route.roles.length && !route.roles.includes(session.user.peran)) return 'forbidden';
    return 'ok';
  });

  const isStandalone = $derived(Boolean(current?.route.standalone));

  $effect(() => {
    if (!session.ready) return;
    if (access === 'login') go(current?.route.loginPath ?? '/');
    else if (access === 'redirect-home') go(homeFor(session.user));
  });

  const nav = $derived.by(() => {
    const u = session.user;
    if (!u) return [{ href: '/', label: 'Masuk staf' }];
    if (u.peran === 'dokter') {
      return [
        { href: '/pakar/dasbor', label: 'Dashboard Pakar' },
        { href: '/kb', label: 'Versi KB' },
      ];
    }
    return [
      { href: '/admin/dasbor', label: 'Dashboard Admin' },
      { href: '/kb', label: 'Versi KB' },
    ];
  });

  function isActive(href: string): boolean {
    return router.path === href || (href !== '/' && router.path.startsWith(href + '/'));
  }

  function logout() {
    clearAuth();
    go('/');
  }
</script>

{#if !isStandalone}
  <a
    class="skip"
    href="#konten"
    onclick={(e) => {
      e.preventDefault();
      document.getElementById('konten')?.focus();
    }}
  >
    Lewati ke konten
  </a>

  <header class="topbar">
    <div class="bar-inner">
      <a href="#{homeFor(session.user)}" class="brand" aria-label="Screna, ke dashboard">
        <BrandLogo size={28} />
        <span>Screna</span>
      </a>
      <nav aria-label="Navigasi utama">
        {#each nav as item (item.href)}
          <a
            href="#{item.href}"
            class={{ active: isActive(item.href) }}
            aria-current={isActive(item.href) ? 'page' : undefined}
          >
            {item.label}
          </a>
        {/each}
        <button
          type="button"
          class="theme-pill"
          onclick={() => webTheme.toggle()}
          aria-label="Ubah tema tampilan"
          title={webTheme.isDark ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
        >
          {webTheme.isDark ? 'Terang' : 'Gelap'}
        </button>
        {#if session.user}
          <span class="who" title={session.user.email}>
            <span class="who-name">{session.user.nama}</span>
            <span class="who-role">{session.user.peran === 'admin' ? 'Admin' : 'Ahli Pakar'}</span>
          </span>
          <button class="linkish" onclick={logout}>Keluar</button>
        {/if}
      </nav>
    </div>
  </header>
{/if}

<main id="konten" tabindex="-1">
  {#if !session.ready && current?.route.roles !== undefined}
    <div class="spinner" role="status" aria-label="Memuat"></div>
  {:else if !current}
    <div class="container narrow stack">
      <h1>Halaman tidak ditemukan</h1>
      <p class="muted">
        Alamat ini tidak tersedia di portal web Screna. Pendaftaran akun pasien tersedia di aplikasi Android Screna,
        sedangkan akun Pakar dibuat langsung oleh Admin.
      </p>
      <div><a class="btn" href="#{homeFor(session.user)}">Kembali ke Halaman Utama</a></div>
    </div>
  {:else if access === 'forbidden'}
    <div class="container narrow">
      <div class="alert warn">
        Halaman ini hanya untuk peran lain. Gunakan menu navigasi sesuai peran akun Anda.
      </div>
    </div>
  {:else if access === 'ok'}
    {@const Page = current.route.component}
    {#key router.path}
      <Page params={current.params} />
    {/key}
  {/if}
</main>

{#if !isStandalone}
  <footer class="footer">
    <div class="foot-inner">
      <p class="small">
        Screna adalah alat skrining awal dan edukasi pencernaan. Hasil skrining bukan diagnosis medis.
      </p>
      <a class="sos" href="tel:119">Darurat? Hubungi 119</a>
    </div>
  </footer>
{/if}

<style>
  .skip {
    position: absolute;
    left: 1rem;
    top: -4rem;
    z-index: 100;
    background: var(--screna-primary);
    color: #fff;
    padding: 0.6rem 1rem;
    border-radius: 999px;
    font-weight: 700;
  }
  .skip:focus {
    top: 0.75rem;
    color: #fff;
  }
  .topbar {
    background: var(--screna-glass);
    backdrop-filter: saturate(1.6) blur(14px);
    border-bottom: 1px solid var(--screna-glass-border);
    position: sticky;
    top: 0;
    z-index: 20;
  }
  .bar-inner {
    max-width: 1060px;
    margin: 0 auto;
    padding: 0.55rem 1.25rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    flex-wrap: wrap;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    font: 800 1.25rem var(--font-head);
    letter-spacing: -0.025em;
    color: var(--tinta);
    text-decoration: none;
    min-height: 44px;
  }
  nav {
    display: flex;
    gap: 0.2rem;
    flex-wrap: wrap;
    align-items: center;
  }
  nav a,
  .linkish {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 40px;
    padding: 0 0.85rem;
    border-radius: 999px;
    color: var(--abu);
    font: 600 0.9rem var(--font);
    text-decoration: none;
    background: none;
    border: none;
    cursor: pointer;
    transition: background-color 0.15s ease, color 0.15s ease;
  }
  nav a:hover,
  .linkish:hover {
    color: var(--tinta);
    background: var(--screna-accent-soft);
  }
  nav a.active {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }
  .theme-pill {
    min-height: 34px;
    padding: 0.25rem 0.75rem;
    border-radius: 999px;
    border: 1px solid var(--garis);
    background: var(--putih);
    color: var(--tinta);
    font: 600 0.8rem var(--font);
    cursor: pointer;
  }
  .theme-pill:hover {
    border-color: var(--screna-primary);
    color: var(--screna-primary);
  }
  .who {
    display: inline-flex;
    flex-direction: column;
    line-height: 1.15;
    padding: 0 0.6rem 0 0.85rem;
    margin-left: 0.35rem;
    border-left: 1px solid var(--garis);
    max-width: 14rem;
  }
  .who-name {
    font-weight: 700;
    font-size: 0.86rem;
    color: var(--tinta);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .who-role {
    font-size: 0.76rem;
    color: var(--abu);
  }
  main {
    min-height: calc(100vh - 140px);
  }
  main:focus {
    outline: none;
  }
  .footer {
    border-top: 1px solid var(--garis);
    background: var(--putih);
  }
  .foot-inner {
    max-width: 1060px;
    margin: 0 auto;
    padding: 1rem 1.25rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1.5rem;
    flex-wrap: wrap;
  }
  .foot-inner p {
    margin: 0;
    color: var(--abu);
    max-width: 60ch;
  }
  .sos {
    font-weight: 700;
    color: var(--t1-teks);
    white-space: nowrap;
  }
  @media (max-width: 520px) {
    .who {
      display: none;
    }
  }
</style>
