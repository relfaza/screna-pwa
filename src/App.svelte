<script lang="ts">
  import type { Component } from 'svelte';
  import type { UserRole } from '../shared/types';
  import { bootstrapSession } from './lib/api';
  import { clearAuth, homeFor, session } from './lib/session.svelte';
  import { go, matchRoute, router } from './lib/router.svelte';
  import Home from './pages/Home.svelte';
  import Login from './pages/Login.svelte';
  import Register from './pages/Register.svelte';
  import Profile from './pages/Profile.svelte';
  import DoctorInbox from './pages/DoctorInbox.svelte';
  import DoctorShare from './pages/DoctorShare.svelte';
  import KbVersions from './pages/KbVersions.svelte';
  import KbVersion from './pages/KbVersion.svelte';
  import Admin from './pages/Admin.svelte';
  import AdminLogin from './pages/AdminLogin.svelte';
  import AdminDashboard from './pages/AdminDashboard.svelte';
  import PakarRegister from './pages/PakarRegister.svelte';
  import PakarForgotPassword from './pages/PakarForgotPassword.svelte';
  import PakarDashboardPlaceholder from './pages/PakarDashboardPlaceholder.svelte';

  interface RouteDef {
    pattern: string;
    component: Component<any>;
    /** undefined = publik; [] = cukup sudah masuk. */
    roles?: UserRole[];
    guestOnly?: boolean;
    standalone?: boolean;
    loginPath?: string;
  }

  const routes: RouteDef[] = [
    { pattern: '/', component: AdminLogin, standalone: true },
    { pattern: '/beranda', component: Home },
    { pattern: '/masuk', component: Login, guestOnly: true },
    { pattern: '/daftar', component: Register, guestOnly: true },
    { pattern: '/profil', component: Profile, roles: ['admin', 'dokter'] },
    { pattern: '/dokter', component: DoctorInbox, roles: ['dokter'] },
    { pattern: '/dokter/berbagi/:token', component: DoctorShare, roles: ['dokter'] },
    { pattern: '/kb', component: KbVersions, roles: ['admin', 'dokter'] },
    { pattern: '/kb/:v', component: KbVersion, roles: ['admin', 'dokter'] },
    { pattern: '/admin', component: Admin, roles: ['admin'] },
    { pattern: '/admin/login', component: AdminLogin, standalone: true },
    { pattern: '/admin/dasbor', component: AdminDashboard, roles: ['admin'], standalone: true, loginPath: '/' },
    { pattern: '/pakar/login', component: AdminLogin, standalone: true },
    { pattern: '/pakar/daftar', component: PakarRegister, standalone: true },
    { pattern: '/pakar/lupa-sandi', component: PakarForgotPassword, standalone: true },
    { pattern: '/pakar/dasbor', component: PakarDashboardPlaceholder, roles: ['dokter'], standalone: true, loginPath: '/' },
  ];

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
    if (access === 'login') go(current?.route.loginPath ?? '/masuk');
    else if (access === 'redirect-home') go(homeFor(session.user));
  });

  const nav = $derived.by(() => {
    const u = session.user;
    if (!u) return [{ href: '/masuk', label: 'Masuk staf' }];
    if (u.peran === 'dokter') return [
      { href: '/kb', label: 'Basis pengetahuan' },
      { href: '/dokter', label: 'Kiriman pasien' },
      { href: '/profil', label: 'Profil' },
    ];
    return [
      { href: '/admin', label: 'Dasbor' },
      { href: '/kb', label: 'Basis pengetahuan' },
      { href: '/profil', label: 'Profil' },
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
  <a class="skip" href="#konten" onclick={(e) => { e.preventDefault(); document.getElementById('konten')?.focus(); }}>Lewati ke konten</a>

  <header class="topbar">
    <div class="bar-inner">
      <a href="#/" class="brand" aria-label="Healio, ke beranda">
        <svg class="mark" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="4" width="18" height="4" rx="2" fill="var(--t1)" />
          <rect x="3" y="10" width="13" height="4" rx="2" fill="var(--t2)" />
          <rect x="3" y="16" width="8" height="4" rx="2" fill="var(--t3)" />
        </svg>
        Healio
      </a>
      <nav aria-label="Navigasi utama">
        {#each nav as item (item.href)}
          <a href="#{item.href}" class={{ active: isActive(item.href) }} aria-current={isActive(item.href) ? 'page' : undefined}
            >{item.label}</a
          >
        {/each}
        {#if session.user}
          <span class="who" title={session.user.email}>
            <span class="who-name">{session.user.nama}</span>
            <span class="who-role">{session.user.peran === 'admin' ? 'Admin' : 'Pakar'}</span>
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
      <p class="muted">Alamat ini tidak ada di Healio. Mungkin tautannya salah ketik atau halamannya sudah dipindah.</p>
      <div><a class="btn" href="#/">Ke beranda</a></div>
    </div>
  {:else if access === 'forbidden'}
    <div class="container narrow">
      <div class="alert warn">Halaman ini hanya untuk peran lain. Gunakan menu di atas untuk halaman yang tersedia bagi Anda.</div>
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
        Healio membantu skrining awal dan edukasi. Hasilnya bukan diagnosis dan tidak menggantikan pemeriksaan tenaga medis.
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
    background: var(--nila);
    color: #fff;
    padding: 0.6rem 1rem;
    border-radius: var(--r-ctrl);
    font-weight: 700;
  }
  .skip:focus {
    top: 0.75rem;
    color: #fff;
  }
  .topbar {
    background: rgba(255, 255, 255, 0.94);
    backdrop-filter: saturate(1.4) blur(8px);
    border-bottom: 1px solid var(--garis);
    position: sticky;
    top: 0;
    z-index: 20;
  }
  .bar-inner {
    max-width: 1040px;
    margin: 0 auto;
    padding: 0.5rem 1.25rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    flex-wrap: wrap;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    font: 800 1.3rem var(--font-head);
    letter-spacing: -0.02em;
    color: var(--tinta);
    text-decoration: none;
    min-height: 44px;
  }
  .mark {
    width: 26px;
    height: 26px;
  }
  nav {
    display: flex;
    gap: 0.15rem;
    flex-wrap: wrap;
    align-items: center;
  }
  nav a,
  .linkish {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 0.8rem;
    border-radius: var(--r-kecil);
    color: var(--abu);
    font: 700 0.97rem var(--font);
    text-decoration: none;
    background: none;
    border: none;
    cursor: pointer;
  }
  nav a:hover,
  .linkish:hover {
    color: var(--tinta);
    background: var(--kertas);
  }
  nav a.active {
    color: var(--nila-tua);
  }
  /* Siapa yang sedang masuk selalu terlihat: penting untuk validasi empat mata. */
  .who {
    display: inline-flex;
    flex-direction: column;
    line-height: 1.15;
    padding: 0 0.6rem 0 0.9rem;
    margin-left: 0.4rem;
    border-left: 1px solid var(--garis);
    max-width: 14rem;
  }
  .who-name {
    font-weight: 700;
    font-size: 0.9rem;
    color: var(--tinta);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .who-role {
    font-size: 0.8rem;
    color: var(--abu);
  }
  @media (max-width: 520px) {
    .who {
      display: none;
    }
  }
  nav a.active::after {
    content: '';
    position: absolute;
    left: 0.8rem;
    right: 0.8rem;
    bottom: 4px;
    height: 3px;
    border-radius: 3px;
    background: var(--nila);
  }
  main {
    min-height: calc(100vh - 150px);
  }
  main:focus {
    outline: none;
  }
  .footer {
    border-top: 1px solid var(--garis);
    background: var(--putih);
  }
  .foot-inner {
    max-width: 1040px;
    margin: 0 auto;
    padding: 1.1rem 1.25rem;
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
  .sos:hover {
    color: var(--t1);
  }
  @media (max-width: 600px) {
    .bar-inner {
      padding: 0.35rem 0.75rem;
    }
    nav a,
    .linkish {
      padding: 0 0.6rem;
      font-size: 0.93rem;
    }
  }
</style>
