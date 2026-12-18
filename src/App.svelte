<script lang="ts">
  import type { Component } from 'svelte';
  import type { UserRole } from '../shared/types';
  import { bootstrapSession } from './lib/api';
  import { clearAuth, homeFor, session } from './lib/session.svelte';
  import { go, matchRoute, router } from './lib/router.svelte';
  import Home from './pages/Home.svelte';
  import Screening from './pages/Screening.svelte';
  import Login from './pages/Login.svelte';
  import Register from './pages/Register.svelte';
  import History from './pages/History.svelte';
  import HistoryDetail from './pages/HistoryDetail.svelte';
  import Profile from './pages/Profile.svelte';
  import DoctorInbox from './pages/DoctorInbox.svelte';
  import DoctorShare from './pages/DoctorShare.svelte';
  import KbVersions from './pages/KbVersions.svelte';
  import KbVersion from './pages/KbVersion.svelte';
  import Admin from './pages/Admin.svelte';

  interface RouteDef {
    pattern: string;
    component: Component<any>;
    /** undefined = publik; [] = cukup sudah masuk. */
    roles?: UserRole[];
    guestOnly?: boolean;
  }

  const routes: RouteDef[] = [
    { pattern: '/', component: Home },
    { pattern: '/skrining', component: Screening },
    { pattern: '/masuk', component: Login, guestOnly: true },
    { pattern: '/daftar', component: Register, guestOnly: true },
    { pattern: '/riwayat', component: History, roles: ['pasien'] },
    { pattern: '/riwayat/:id', component: HistoryDetail, roles: ['pasien'] },
    { pattern: '/profil', component: Profile, roles: [] },
    { pattern: '/dokter', component: DoctorInbox, roles: ['dokter'] },
    { pattern: '/dokter/berbagi/:token', component: DoctorShare, roles: ['dokter'] },
    { pattern: '/kb', component: KbVersions, roles: ['admin', 'dokter'] },
    { pattern: '/kb/:v', component: KbVersion, roles: ['admin', 'dokter'] },
    { pattern: '/admin', component: Admin, roles: ['admin'] },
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

  $effect(() => {
    if (!session.ready) return;
    if (access === 'login') go('/masuk');
    else if (access === 'redirect-home') go(homeFor(session.user));
  });

  const nav = $derived.by(() => {
    const u = session.user;
    if (!u) return [
      { href: '/skrining', label: 'Skrining' },
      { href: '/masuk', label: 'Masuk' },
      { href: '/daftar', label: 'Daftar' },
    ];
    if (u.peran === 'pasien') return [
      { href: '/skrining', label: 'Skrining' },
      { href: '/riwayat', label: 'Riwayat' },
      { href: '/profil', label: 'Profil' },
    ];
    if (u.peran === 'dokter') return [
      { href: '/dokter', label: 'Pasien' },
      { href: '/kb', label: 'Basis Pengetahuan' },
      { href: '/skrining', label: 'Skrining' },
      { href: '/profil', label: 'Profil' },
    ];
    return [
      { href: '/admin', label: 'Dasbor' },
      { href: '/kb', label: 'Basis Pengetahuan' },
      { href: '/skrining', label: 'Skrining' },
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

<header class="topbar">
  <div class="container bar-inner">
    <a href="#/" class="brand" aria-label="Healio beranda">
      <span class="logo" aria-hidden="true">✚</span> Healio
    </a>
    <nav aria-label="Navigasi utama">
      {#each nav as item (item.href)}
        <a href="#{item.href}" class:active={isActive(item.href)}>{item.label}</a>
      {/each}
      {#if session.user}
        <button class="linkish" onclick={logout}>Keluar</button>
      {/if}
    </nav>
  </div>
</header>

<main>
  {#if !session.ready && current?.route.roles !== undefined}
    <div class="spinner" aria-label="Memuat"></div>
  {:else if !current}
    <div class="container narrow card center stack">
      <h1>Halaman tidak ditemukan</h1>
      <div><a class="btn" href="#/">Ke beranda</a></div>
    </div>
  {:else if access === 'forbidden'}
    <div class="container narrow">
      <div class="alert warn">Halaman ini tidak tersedia untuk peran Anda.</div>
    </div>
  {:else if access === 'ok'}
    {@const Page = current.route.component}
    {#key router.path}
      <Page params={current.params} />
    {/key}
  {/if}
</main>

<footer class="footer">
  <div class="container small muted">
    Healio adalah alat bantu skrining awal dan edukasi, bukan pengganti pemeriksaan tenaga medis. Keadaan darurat:
    <a href="tel:119"><strong>hubungi 119</strong></a>.
  </div>
</footer>

<style>
  .topbar {
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    position: sticky;
    top: 0;
    z-index: 20;
  }
  .bar-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding-top: 0.6rem;
    padding-bottom: 0.6rem;
    flex-wrap: wrap;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    font: 700 1.25rem var(--font-head);
    color: var(--primary-700);
    text-decoration: none;
  }
  .logo {
    display: inline-grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: 9px;
    background: var(--primary);
    color: #fff;
    font-size: 1rem;
  }
  nav {
    display: flex;
    gap: 0.2rem;
    flex-wrap: wrap;
    align-items: center;
  }
  nav a,
  .linkish {
    padding: 0.45rem 0.75rem;
    border-radius: 999px;
    color: var(--muted);
    font-weight: 600;
    font-size: 0.92rem;
    text-decoration: none;
    background: none;
    border: none;
    cursor: pointer;
    font-family: var(--font);
  }
  nav a:hover,
  .linkish:hover {
    background: var(--primary-50);
    color: var(--primary-700);
  }
  nav a.active {
    background: var(--primary-50);
    color: var(--primary-700);
  }
  main {
    min-height: calc(100vh - 140px);
  }
  .footer {
    border-top: 1px solid var(--border);
    background: var(--surface);
  }
  .footer .container {
    padding-top: 1rem;
    padding-bottom: 1rem;
  }
</style>
