<script lang="ts">
  import { onMount } from 'svelte';
  import type { UserProfile } from '../../shared/types';
  import { errorMessage } from '../lib/api';
  import {
    changeOwnPassword,
    loginAdmin,
    saveLastAdminAudit,
    validateAdminIdentity,
    type AdminLoginAudit,
  } from '../lib/adminAuth';
  import {
    consumePakarFlash,
    resubmitPakarStr,
    validatePakarPassword,
    validatePakarStr,
    type PakarSummary,
  } from '../lib/pakarAuth';
  import { go } from '../lib/router.svelte';
  import { setAuth } from '../lib/session.svelte';
  import { webTheme } from '../lib/theme.svelte';
  import BrandLogo from '../components/BrandLogo.svelte';

  type ScreenState =
    | { kind: 'login' }
    | { kind: 'force-password'; user: UserProfile; auditLog?: AdminLoginAudit; currentPassword: string }
    | { kind: 'pending'; pakar: PakarSummary; notice?: string }
    | { kind: 'rejected'; pakar: PakarSummary; alasan: string; resubmitToken: string };

  let screen = $state<ScreenState>({ kind: 'login' });

  let identitas = $state('');
  let password = $state('');
  let showPassword = $state(false);
  let busy = $state(false);

  let identityError = $state<string | null>(null);
  let passwordError = $state<string | null>(null);
  let formError = $state<string | null>(null);
  let flashNotice = $state<string | null>(null);

  // State ganti kata sandi wajib saat login pertama akun buatan Admin
  let newPassword = $state('');
  let confirmPassword = $state('');
  let showNewPassword = $state(false);
  let forcePwBusy = $state(false);
  let forcePwError = $state<string | null>(null);

  // State unggah ulang STR bila akun Pakar berstatus Ditolak
  let showResubmitForm = $state(false);
  let newStrNumber = $state('');
  let newStrFileName = $state('');
  let resubmitError = $state<string | null>(null);
  let resubmitBusy = $state(false);

  const showDemoHelpers =
    import.meta.env.DEV ||
    (typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'));

  const demoAccounts = [
    { label: 'Admin Sistem', identitas: 'admin@screna.id', tag: 'Admin', tone: 'admin' },
    { label: 'Dokter Terverifikasi, dr. Sari', identitas: 'sari@screna.id', tag: 'Terverifikasi', tone: 'verified' },
    { label: 'Dokter Menunggu Verifikasi, dr. Hendra', identitas: 'hendra@screna.id', tag: 'Menunggu', tone: 'pending' },
  ];

  onMount(() => {
    flashNotice = consumePakarFlash();
  });

  function fillDemo(demoIdentitas: string) {
    identitas = demoIdentitas;
    password = 'Screna123!';
    identityError = null;
    passwordError = null;
    formError = null;
  }

  function clearIdentityError() {
    if (identityError) identityError = null;
    if (formError) formError = null;
  }

  function clearPasswordError() {
    if (passwordError) passwordError = null;
    if (formError) formError = null;
  }

  function backToLogin() {
    screen = { kind: 'login' };
    showResubmitForm = false;
    resubmitError = null;
    forcePwError = null;
    newPassword = '';
    confirmPassword = '';
    password = '';
    formError = null;
  }

  function enterDashboard(user: UserProfile, auditLog?: AdminLoginAudit) {
    if (user.peran === 'admin') {
      if (auditLog) saveLastAdminAudit(auditLog);
      go('/admin/dasbor');
    } else {
      go('/pakar/dasbor');
    }
  }

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    formError = null;
    flashNotice = null;

    const idErr = validateAdminIdentity(identitas);
    const pwErr = password.length === 0 ? 'Kata sandi wajib diisi.' : null;
    identityError = idErr;
    passwordError = pwErr;

    if (idErr || pwErr) return;

    busy = true;
    try {
      const res = await loginAdmin(identitas, password);
      if (res.status === 'PENDING') {
        screen = { kind: 'pending', pakar: res.pakar };
        return;
      }
      if (res.status === 'REJECTED') {
        newStrNumber = res.pakar.nomorStr ?? '';
        newStrFileName = '';
        showResubmitForm = false;
        resubmitError = null;
        screen = {
          kind: 'rejected',
          pakar: res.pakar,
          alasan: res.alasanPenolakan,
          resubmitToken: res.resubmitToken,
        };
        return;
      }

      if (res.user.peran !== 'admin' && res.user.peran !== 'dokter') {
        formError = 'Akun pasien digunakan di aplikasi Android Screna. Portal web khusus Admin dan Ahli Pakar.';
        return;
      }

      setAuth(res.token, res.user);
      if (res.user.wajibGantiSandi) {
        newPassword = '';
        confirmPassword = '';
        forcePwError = null;
        screen = {
          kind: 'force-password',
          user: res.user,
          auditLog: res.auditLog,
          currentPassword: password,
        };
        return;
      }

      enterDashboard(res.user, res.auditLog);
    } catch (err) {
      formError = errorMessage(err);
    } finally {
      busy = false;
    }
  }

  async function handleForcePasswordSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (screen.kind !== 'force-password' || forcePwBusy) return;
    forcePwError = null;

    const pwErr = validatePakarPassword(newPassword);
    if (pwErr) {
      forcePwError = pwErr;
      return;
    }
    if (newPassword === screen.currentPassword) {
      forcePwError = 'Kata sandi baru harus berbeda dari kata sandi sementara.';
      return;
    }
    if (newPassword !== confirmPassword) {
      forcePwError = 'Konfirmasi kata sandi baru tidak sama.';
      return;
    }

    forcePwBusy = true;
    try {
      const updated = await changeOwnPassword({
        passwordLama: screen.currentPassword,
        passwordBaru: newPassword,
        konfirmasiPassword: confirmPassword,
      });
      setAuth(updated.token, updated.user);
      enterDashboard(updated.user, screen.auditLog);
    } catch (err) {
      forcePwError = errorMessage(err);
    } finally {
      forcePwBusy = false;
    }
  }

  function handleStrFilePick(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    resubmitError = null;
    if (!file) {
      newStrFileName = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      resubmitError = 'Ukuran dokumen STR maksimal 5 MB.';
      input.value = '';
      newStrFileName = '';
      return;
    }
    newStrFileName = file.name;
  }

  async function handleResubmitSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (screen.kind !== 'rejected' || resubmitBusy) return;
    resubmitError = null;

    const strErr = validatePakarStr(newStrNumber);
    if (strErr) {
      resubmitError = strErr;
      return;
    }
    if (!newStrFileName.trim()) {
      resubmitError = 'Silakan pilih file dokumen STR terbaru (PDF, JPG, atau PNG).';
      return;
    }

    resubmitBusy = true;
    try {
      const res = await resubmitPakarStr({
        resubmitToken: screen.resubmitToken,
        nomorStr: newStrNumber.trim(),
        dokumenStrNama: newStrFileName.trim(),
      });
      screen = {
        kind: 'pending',
        pakar: res.pakar,
        notice: res.message,
      };
      showResubmitForm = false;
    } catch (err) {
      resubmitError = errorMessage(err);
    } finally {
      resubmitBusy = false;
    }
  }
</script>

<svelte:head>
  <title>Masuk Staf - Screna</title>
</svelte:head>

<div class="screna-shell">
  <button
    type="button"
    class="theme-float"
    onclick={() => webTheme.toggle()}
    aria-label="Ubah tema tampilan"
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
      <span>Mode Terang</span>
    {:else}
      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path
          d="M15.75 12.2A6.25 6.25 0 0 1 7.8 4.25a6.25 6.25 0 1 0 7.95 7.95Z"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linejoin="round"
        />
      </svg>
      <span>Mode Gelap</span>
    {/if}
  </button>

  <div class="screna-wrapper">
    {#if screen.kind === 'login'}
      <section class="login-card" aria-labelledby="admin-login-title">
        <header class="brand-header">
          <div class="brand-row">
            <div class="brand-mark" aria-hidden="true">
              <BrandLogo size={48} variant="circle" />
            </div>
            <div class="brand-titles">
              <span class="brand-name">Screna</span>
              <span class="brand-pill">Portal Admin &amp; Ahli Pakar</span>
            </div>
          </div>

          <h1 id="admin-login-title">Masuk ke Portal Staf</h1>
          <p class="brand-sub">
            Khusus Admin Sistem dan Dokter Pakar terverifikasi. Pasien menggunakan aplikasi Android Screna.
          </p>
        </header>

        {#if flashNotice}
          <div class="success-banner" role="status" aria-live="polite">
            <svg class="banner-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="10" cy="10" r="8.25" stroke="currentColor" stroke-width="1.6" />
              <path d="M6.75 10.25L9 12.5L13.5 7.75" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <span>{flashNotice}</span>
          </div>
        {/if}

        <form class="login-form" novalidate onsubmit={handleSubmit}>
          {#if formError}
            <div class="error-banner" role="alert" aria-live="assertive">
              <svg class="banner-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <circle cx="10" cy="10" r="8.25" stroke="currentColor" stroke-width="1.6" />
                <path d="M10 6.25V10.75" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                <circle cx="10" cy="13.5" r="0.95" fill="currentColor" />
              </svg>
              <span>{formError}</span>
            </div>
          {/if}

          <div class="form-field">
            <label class="field-label" for="admin-identitas">Email atau Nomor HP</label>
            <input
              id="admin-identitas"
              class="field-input"
              class:has-error={Boolean(identityError)}
              type="text"
              inputmode="email"
              autocomplete="username"
              placeholder="nama@screna.id atau 08..."
              bind:value={identitas}
              oninput={clearIdentityError}
              disabled={busy}
              aria-invalid={Boolean(identityError)}
              aria-describedby={identityError ? 'identitas-error' : undefined}
            />
            {#if identityError}
              <p id="identitas-error" class="field-error" role="alert">{identityError}</p>
            {/if}
          </div>

          <div class="form-field">
            <div class="label-row">
              <label class="field-label" for="admin-password">Kata Sandi</label>
              <a class="inline-link" href="#/pakar/lupa-sandi">Lupa Kata Sandi?</a>
            </div>
            <div class="password-wrap">
              <input
                id="admin-password"
                class="field-input password-input"
                class:has-error={Boolean(passwordError)}
                type={showPassword ? 'text' : 'password'}
                autocomplete="current-password"
                placeholder="Masukkan kata sandi"
                bind:value={password}
                oninput={clearPasswordError}
                disabled={busy}
                aria-invalid={Boolean(passwordError)}
                aria-describedby={passwordError ? 'password-error' : undefined}
              />
              <button
                type="button"
                class="eye-btn"
                onclick={() => (showPassword = !showPassword)}
                disabled={busy}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                aria-pressed={showPassword}
                title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              >
                {#if showPassword}
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M3 3L21 21M10.58 10.58A2 2 0 0 0 13.42 13.42M9.88 5.09A9.77 9.77 0 0 1 12 4.86C16.82 4.86 20.47 8.11 21.75 12C21.25 13.52 20.38 14.9 19.22 16.03M6.53 6.53C4.47 7.86 2.94 9.79 2.25 12C3.53 15.89 7.18 19.14 12 19.14C13.68 19.14 15.27 18.74 16.67 18.03"
                      stroke="currentColor"
                      stroke-width="1.8"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                {:else}
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M2.25 12C3.53 8.11 7.18 4.86 12 4.86C16.82 4.86 20.47 8.11 21.75 12C20.47 15.89 16.82 19.14 12 19.14C7.18 19.14 3.53 15.89 2.25 12Z"
                      stroke="currentColor"
                      stroke-width="1.8"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                    <circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.8" />
                  </svg>
                {/if}
              </button>
            </div>
            {#if passwordError}
              <p id="password-error" class="field-error" role="alert">{passwordError}</p>
            {/if}
          </div>

          <button class="submit-btn" type="submit" disabled={busy} aria-busy={busy}>
            {#if busy}
              <span class="btn-spinner" aria-hidden="true"></span>
              <span>Memproses...</span>
            {:else}
              <span>Masuk</span>
            {/if}
          </button>

          <p class="provision-note">
            Akun Ahli Pakar dibuat dan diaktifkan langsung oleh Admin Sistem Screna.
          </p>
        </form>
      </section>

      {#if showDemoHelpers}
        <details class="demo-acc" open>
          <summary>Akun demo (lokal)</summary>
          <div class="demo-body">
            <p class="demo-pw">Kata sandi akun demo: <code>Screna123!</code></p>
            <div class="demo-list">
              {#each demoAccounts as account (account.identitas)}
                <button
                  type="button"
                  class="demo-btn"
                  disabled={busy}
                  onclick={() => fillDemo(account.identitas)}
                >
                  <span>{account.label}</span>
                  <span class={`demo-tag ${account.tone}`}>{account.tag}</span>
                </button>
              {/each}
            </div>
          </div>
        </details>
      {/if}
    {:else if screen.kind === 'force-password'}
      <section class="status-card force-pw" aria-labelledby="force-pw-title">
        <span class="status-pill sky">Keamanan Akun Staf</span>
        <h1 id="force-pw-title">Buat Kata Sandi Baru</h1>
        <p class="status-desc">
          Halo <strong>{screen.user.nama}</strong>. Demi keamanan, Anda wajib mengganti kata sandi sementara dari Admin
          sebelum masuk ke portal Screna.
        </p>

        <form class="login-form" novalidate onsubmit={handleForcePasswordSubmit}>
          {#if forcePwError}
            <div class="error-banner" role="alert">
              <span>{forcePwError}</span>
            </div>
          {/if}

          <div class="form-field">
            <label class="field-label" for="force-new-pw">Kata Sandi Baru</label>
            <input
              id="force-new-pw"
              class="field-input"
              type={showNewPassword ? 'text' : 'password'}
              autocomplete="new-password"
              placeholder="Minimal 8 karakter, huruf dan angka"
              bind:value={newPassword}
              oninput={() => (forcePwError = null)}
              disabled={forcePwBusy}
            />
          </div>

          <div class="form-field">
            <label class="field-label" for="force-confirm-pw">Konfirmasi Kata Sandi Baru</label>
            <input
              id="force-confirm-pw"
              class="field-input"
              type={showNewPassword ? 'text' : 'password'}
              autocomplete="new-password"
              placeholder="Ulangi kata sandi baru"
              bind:value={confirmPassword}
              oninput={() => (forcePwError = null)}
              disabled={forcePwBusy}
            />
          </div>

          <label class="toggle-check">
            <input type="checkbox" bind:checked={showNewPassword} disabled={forcePwBusy} />
            <span>Tampilkan kata sandi</span>
          </label>

          <button type="submit" class="submit-btn" disabled={forcePwBusy}>
            {forcePwBusy ? 'Menyimpan...' : 'Simpan dan Lanjut ke Dashboard'}
          </button>
          <button type="button" class="secondary-btn" disabled={forcePwBusy} onclick={backToLogin}>
            Batal
          </button>
        </form>
      </section>
    {:else if screen.kind === 'pending'}
      <section class="status-card pending" aria-labelledby="pending-title">
        <div class="status-icon pending" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.9" />
            <path d="M12 7.5V12.25L15 14" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </div>

        <span class="status-pill pending">Status STR: Menunggu Verifikasi</span>
        <h1 id="pending-title">Menunggu verifikasi STR oleh Admin</h1>
        <p class="status-desc">
          {screen.notice ??
            'Kredensial akun Anda valid, namun akses ke Panel Pakar Klinis Screna baru aktif setelah nomor dan dokumen STR Anda diverifikasi oleh Admin.'}
        </p>

        <dl class="info-box">
          <div>
            <dt>Nama Pakar</dt>
            <dd>{screen.pakar.nama}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{screen.pakar.email}</dd>
          </div>
          <div>
            <dt>Nomor STR</dt>
            <dd class="mono">{screen.pakar.nomorStr ?? '-'}</dd>
          </div>
          <div>
            <dt>Fasilitas Kesehatan</dt>
            <dd>{screen.pakar.instansi ?? '-'}</dd>
          </div>
        </dl>

        <button type="button" class="submit-btn" onclick={backToLogin}>Kembali ke Login</button>
      </section>
    {:else}
      <section class="status-card rejected" aria-labelledby="rejected-title">
        <div class="status-icon rejected" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.9" />
            <path d="M9.25 9.25L14.75 14.75M14.75 9.25L9.25 14.75" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" />
          </svg>
        </div>

        <span class="status-pill rejected">Status STR: Ditolak</span>
        <h1 id="rejected-title">Verifikasi STR Ditolak</h1>
        <p class="status-desc">
          Pengajuan verifikasi STR untuk <strong>{screen.pakar.nama}</strong> belum dapat disetujui oleh Admin. Silakan
          tinjau alasan di bawah ini lalu unggah ulang dokumen STR Anda.
        </p>

        <div class="reason-box" role="alert">
          <strong>Alasan Penolakan:</strong>
          <p>{screen.alasan}</p>
        </div>

        {#if showResubmitForm}
          <form class="login-form" novalidate onsubmit={handleResubmitSubmit}>
            {#if resubmitError}
              <div class="error-banner" role="alert">
                <span>{resubmitError}</span>
              </div>
            {/if}

            <div class="form-field">
              <label class="field-label" for="resubmit-str">Nomor STR Terbaru</label>
              <input
                id="resubmit-str"
                class="field-input"
                type="text"
                placeholder="31.1.1.100.4.24.209184"
                bind:value={newStrNumber}
                disabled={resubmitBusy}
              />
            </div>

            <div class="form-field">
              <label class="field-label" for="resubmit-file">Unggah Dokumen STR (PDF/JPG/PNG, maks. 5 MB)</label>
              <input
                id="resubmit-file"
                class="file-input"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onchange={handleStrFilePick}
                disabled={resubmitBusy}
              />
              {#if newStrFileName}
                <span class="file-picked">Berkas dipilih: {newStrFileName}</span>
              {/if}
            </div>

            <div class="action-row">
              <button
                type="button"
                class="secondary-btn"
                disabled={resubmitBusy}
                onclick={() => (showResubmitForm = false)}
              >
                Batal
              </button>
              <button type="submit" class="submit-btn" disabled={resubmitBusy}>
                {resubmitBusy ? 'Mengunggah...' : 'Kirim Ulang STR'}
              </button>
            </div>
          </form>
        {:else}
          <div class="action-stack">
            <button type="button" class="submit-btn" onclick={() => (showResubmitForm = true)}>
              Unggah Ulang STR
            </button>
            <button type="button" class="secondary-btn" onclick={backToLogin}>Kembali ke Login</button>
          </div>
        {/if}
      </section>
    {/if}
  </div>
</div>

<style>
  .screna-shell {
    position: relative;
    min-height: 100vh;
    width: 100%;
    background: var(--screna-page-bg);
    color: var(--screna-text);
    font-family: var(--screna-font);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 3.5rem 1.25rem 2.25rem;
  }

  .theme-float {
    position: fixed;
    top: 1.15rem;
    right: 1.25rem;
    z-index: 30;
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.48rem 0.9rem;
    border-radius: 999px;
    border: 1px solid var(--screna-glass-border);
    background: var(--screna-glass);
    backdrop-filter: saturate(1.6) blur(14px);
    color: var(--screna-text);
    font: 600 0.8rem/1 var(--screna-font);
    cursor: pointer;
    box-shadow: var(--screna-shadow-sm);
    transition: border-color 0.15s ease, transform 0.12s ease;
  }

  .theme-float:hover {
    border-color: var(--screna-primary);
  }

  .theme-float:active {
    transform: scale(0.97);
  }

  .theme-float svg {
    width: 16px;
    height: 16px;
  }

  .screna-wrapper {
    width: 100%;
    max-width: 446px;
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .login-card,
  .status-card {
    width: 100%;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 24px;
    padding: 2.15rem 2rem;
    box-shadow: var(--screna-shadow-md);
  }

  .status-card.pending {
    border-color: var(--t2-garis);
  }

  .status-card.rejected {
    border-color: var(--t1-garis);
  }

  .status-card.force-pw {
    border-color: var(--screna-accent-border);
  }

  .brand-header {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.7rem;
    margin-bottom: 1.55rem;
    text-align: center;
  }

  .brand-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.75rem;
  }

  .brand-mark {
    width: 48px;
    height: 48px;
    flex-shrink: 0;
    border-radius: 50%;
    display: grid;
    place-items: center;
  }

  .brand-titles {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.2rem;
  }

  .brand-name {
    font-size: 1.42rem;
    font-weight: 800;
    letter-spacing: -0.03em;
    color: var(--screna-text);
    line-height: 1;
  }

  .brand-pill {
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--nila-gelap);
    background: var(--screna-accent-bg);
    padding: 0.16rem 0.55rem;
    border-radius: 999px;
  }

  .brand-header h1,
  .status-card h1 {
    margin: 0.25rem 0 0;
    font-size: 1.38rem;
    font-weight: 800;
    color: var(--screna-text);
    letter-spacing: -0.025em;
  }

  .brand-sub {
    margin: 0;
    font-size: 0.85rem;
    line-height: 1.5;
    color: var(--screna-text-secondary);
  }

  .status-desc {
    margin: 0.45rem 0 1.25rem;
    font-size: 0.89rem;
    line-height: 1.55;
    color: var(--screna-text-secondary);
  }

  .login-form {
    display: flex;
    flex-direction: column;
    gap: 1.05rem;
  }

  .error-banner,
  .success-banner {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    padding: 0.82rem 0.95rem;
    border-radius: 14px;
    font-size: 0.86rem;
    font-weight: 600;
    line-height: 1.45;
  }

  .error-banner {
    background: var(--t1-latar);
    border: 1px solid var(--t1-garis);
    color: var(--t1-teks);
  }

  .success-banner {
    background: var(--t3-latar);
    border: 1px solid var(--t3-garis);
    color: var(--t3-teks);
    margin-bottom: 1rem;
  }

  .banner-icon {
    width: 19px;
    height: 19px;
    flex-shrink: 0;
    margin-top: 0.05rem;
  }

  .form-field {
    display: flex;
    flex-direction: column;
    gap: 0.38rem;
  }

  .label-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .field-label {
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--screna-text);
  }

  .inline-link {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--screna-primary);
    text-decoration: none;
  }

  .inline-link:hover {
    text-decoration: underline;
  }

  .field-input {
    width: 100%;
    min-height: 46px;
    padding: 0.65rem 0.92rem;
    border: 1px solid var(--screna-border);
    border-radius: 13px;
    background: var(--screna-surface-2);
    color: var(--screna-text);
    font: 400 0.93rem/1.4 var(--screna-font);
  }

  .field-input:focus {
    outline: none;
    background: var(--screna-surface);
    border-color: var(--screna-primary);
    box-shadow: var(--fokus);
  }

  .field-input.has-error {
    border-color: var(--t1);
  }

  .password-wrap {
    position: relative;
    display: flex;
    align-items: center;
  }

  .password-input {
    padding-right: 2.9rem;
  }

  .eye-btn {
    position: absolute;
    right: 0.45rem;
    width: 36px;
    height: 36px;
    border: none;
    border-radius: 9px;
    background: transparent;
    color: var(--screna-text-secondary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
  }

  .eye-btn:hover:not(:disabled) {
    color: var(--screna-primary);
    background: var(--screna-accent-bg);
  }

  .eye-btn svg {
    width: 19px;
    height: 19px;
  }

  .field-error {
    margin: 0;
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--t1-teks);
  }

  .toggle-check {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.84rem;
    color: var(--screna-text-secondary);
    cursor: pointer;
  }

  .toggle-check input {
    width: 17px;
    height: 17px;
    min-height: auto;
    accent-color: var(--screna-primary);
  }

  .submit-btn {
    margin-top: 0.25rem;
    width: 100%;
    min-height: 48px;
    border: none;
    border-radius: 999px;
    background: var(--screna-primary);
    color: #ffffff;
    font: 700 0.95rem/1 var(--screna-font);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.55rem;
    cursor: pointer;
    box-shadow: 0 6px 18px rgba(14, 165, 233, 0.26);
    transition: transform 0.12s ease, opacity 0.15s ease;
  }

  .submit-btn:hover:not(:disabled) {
    opacity: 0.95;
  }

  .submit-btn:active:not(:disabled) {
    transform: scale(0.98);
  }

  .submit-btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .secondary-btn {
    width: 100%;
    min-height: 44px;
    border: 1px solid var(--screna-border);
    border-radius: 999px;
    background: var(--screna-surface);
    color: var(--screna-text);
    font: 600 0.88rem/1 var(--screna-font);
    cursor: pointer;
  }

  .secondary-btn:hover:not(:disabled) {
    background: var(--screna-surface-2);
  }

  .provision-note {
    margin: 0.25rem 0 0;
    text-align: center;
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
    line-height: 1.45;
  }

  .btn-spinner {
    width: 17px;
    height: 17px;
    border: 2.2px solid rgba(255, 255, 255, 0.38);
    border-top-color: #ffffff;
    border-radius: 50%;
    animation: screna-spin 0.75s linear infinite;
  }

  @keyframes screna-spin {
    to {
      transform: rotate(360deg);
    }
  }

  .demo-acc {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 20px;
    overflow: hidden;
    box-shadow: var(--screna-shadow-sm);
  }

  .demo-acc summary {
    cursor: pointer;
    padding: 0.85rem 1.2rem;
    font-size: 0.84rem;
    font-weight: 700;
    color: var(--screna-text-secondary);
    list-style: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .demo-acc summary::-webkit-details-marker {
    display: none;
  }

  .demo-body {
    padding: 0 1.1rem 1.05rem;
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }

  .demo-pw {
    margin: 0;
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
  }

  .demo-list {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .demo-btn {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    padding: 0.58rem 0.85rem;
    border-radius: 12px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface-2);
    color: var(--screna-text);
    font: 600 0.82rem/1.3 var(--screna-font);
    text-align: left;
    cursor: pointer;
    transition: border-color 0.14s ease, background-color 0.14s ease, transform 0.1s ease;
  }

  .demo-btn:hover:not(:disabled) {
    border-color: var(--screna-primary);
    background: var(--screna-accent-soft);
  }

  .demo-btn:active:not(:disabled) {
    transform: scale(0.99);
  }

  .demo-tag {
    font-size: 0.72rem;
    font-weight: 700;
    padding: 0.18rem 0.55rem;
    border-radius: 999px;
    white-space: nowrap;
  }

  .demo-tag.admin {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .demo-tag.verified {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .demo-tag.pending {
    background: var(--t2-latar);
    color: var(--t2-teks);
  }

  .demo-tag.rejected {
    background: var(--t1-latar);
    color: var(--t1-teks);
  }

  .status-icon {
    width: 48px;
    height: 48px;
    border-radius: 14px;
    display: grid;
    place-items: center;
    margin-bottom: 0.85rem;
  }

  .status-icon svg {
    width: 26px;
    height: 26px;
  }

  .status-icon.pending {
    background: var(--t2-latar);
    color: var(--t2-teks);
  }

  .status-icon.rejected {
    background: var(--t1-latar);
    color: var(--t1-teks);
  }

  .status-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.24rem 0.68rem;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 700;
    margin-bottom: 0.45rem;
  }

  .status-pill.sky {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .status-pill.pending {
    background: var(--t2-latar);
    color: var(--t2-teks);
  }

  .status-pill.rejected {
    background: var(--t1-latar);
    color: var(--t1-teks);
  }

  .info-box {
    margin: 0 0 1.25rem;
    padding: 0.9rem 1rem;
    border-radius: 14px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .info-box > div {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    font-size: 0.84rem;
  }

  .info-box dt {
    color: var(--screna-text-secondary);
  }

  .info-box dd {
    margin: 0;
    font-weight: 600;
    color: var(--screna-text);
    text-align: right;
  }

  .info-box dd.mono {
    font-family: var(--font-mono);
  }

  .reason-box {
    padding: 0.85rem 1rem;
    border-radius: 14px;
    background: var(--t1-latar);
    border: 1px solid var(--t1-garis);
    color: var(--t1-teks);
    font-size: 0.85rem;
    margin-bottom: 1.1rem;
  }

  .reason-box p {
    margin: 0.3rem 0 0;
  }

  .file-input {
    font: 400 0.84rem var(--screna-font);
    color: var(--screna-text-secondary);
    padding: 0.55rem 0.7rem;
    border: 1.5px dashed var(--screna-border);
    border-radius: 12px;
    background: var(--screna-surface-2);
  }

  .file-picked {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--screna-primary);
  }

  .action-row {
    display: grid;
    grid-template-columns: 1fr 1.3fr;
    gap: 0.65rem;
  }

  .action-stack {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }
</style>
