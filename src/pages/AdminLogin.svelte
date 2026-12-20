<script lang="ts">
  import { onMount } from 'svelte';
  import { errorMessage } from '../lib/api';
  import { loginAdmin, saveLastAdminAudit, validateAdminIdentity } from '../lib/adminAuth';
  import {
    consumePakarFlash,
    resubmitPakarStr,
    validatePakarStr,
    type PakarSummary,
  } from '../lib/pakarAuth';
  import { go } from '../lib/router.svelte';
  import { session, setAuth } from '../lib/session.svelte';

  type ScreenState =
    | { kind: 'login' }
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

  // State unggah ulang STR bila akun Pakar berstatus Ditolak
  let showResubmitForm = $state(false);
  let newStrNumber = $state('');
  let newStrFileName = $state('');
  let resubmitError = $state<string | null>(null);
  let resubmitBusy = $state(false);

  const demoAccounts = [
    { label: 'Admin sistem', identitas: 'admin@healio.id', tag: 'Admin', tone: 'admin' },
    { label: 'Pakar terverifikasi — dr. Sari', identitas: 'sari@healio.id', tag: 'Terverifikasi', tone: 'verified' },
    { label: 'Pakar menunggu verifikasi — dr. Hendra', identitas: 'hendra@healio.id', tag: 'Pending', tone: 'pending' },
    { label: 'Pakar ditolak — dr. Ratna', identitas: 'ratna@screna.id', tag: 'Ditolak', tone: 'rejected' },
  ];

  onMount(() => {
    flashNotice = consumePakarFlash();
  });

  $effect(() => {
    if (!session.ready || !session.user) return;
    if (session.user.peran === 'admin') go('/admin/dasbor');
    else if (session.user.peran === 'dokter' && session.user.statusVerifikasi === 'VERIFIED') go('/pakar/dasbor');
  });

  function fillDemo(demoIdentitas: string) {
    identitas = demoIdentitas;
    password = 'Healio123!';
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
    password = '';
    formError = null;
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
        formError = 'Email/No. HP atau kata sandi salah';
        return;
      }

      setAuth(res.token, res.user);
      if (res.user.peran === 'admin') {
        saveLastAdminAudit(res.auditLog);
        go('/admin/dasbor');
      } else {
        go('/pakar/dasbor');
      }
    } catch (err) {
      formError = errorMessage(err);
    } finally {
      busy = false;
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
  <title>Login — Screna</title>
</svelte:head>

<div class="screna-shell">
  <div class="screna-wrapper">
    {#if screen.kind === 'login'}
      <section class="login-card" aria-labelledby="admin-login-title">
        <header class="brand-header">
          <div class="brand-row">
            <div class="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect width="32" height="32" rx="9" fill="#0E7C7B" />
                <path
                  d="M16 7.5V24.5M7.5 16H24.5"
                  stroke="#FFFFFF"
                  stroke-width="2.75"
                  stroke-linecap="round"
                />
                <circle cx="23" cy="9" r="2.25" fill="#9CE3DF" />
              </svg>
            </div>
            <span class="brand-name">Screna</span>
          </div>

          <h1 id="admin-login-title">Login</h1>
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
              placeholder="Email atau nomor HP"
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

          <p class="switch-row">
            Pakar baru? <a class="inline-link strong" href="#/pakar/daftar">Daftar</a>
          </p>
        </form>
      </section>

      <details class="demo-acc" open>
        <summary>Akun demo (prototipe)</summary>
        <div class="demo-body">
          <p class="demo-pw">Kata sandi semua akun demo: <code>Healio123!</code></p>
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
            'Kredensial akun Anda valid, namun akses ke Panel Pakar Klinis Screna baru akan aktif setelah nomor dan dokumen STR Anda diverifikasi oleh Admin.'}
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

        <button type="button" class="submit-btn" onclick={backToLogin}>Kembali ke Login / Keluar</button>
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
    --screna-primary: #0e7c7b;
    --screna-primary-hover: #0b6362;
    --screna-primary-active: #084d4c;
    --screna-accent-bg: #e6f4f3;
    --screna-page-bg: #f5f7fa;
    --screna-surface: #ffffff;
    --screna-text: #1f2933;
    --screna-text-secondary: #616e7c;
    --screna-border: #dce3ea;
    --screna-error: #c62828;
    --screna-error-bg: #fdecea;
    --screna-warn: #e08e0b;
    --screna-warn-bg: #fff4e0;
    --screna-ok: #2e7d32;
    --screna-ok-bg: #e8f5e9;
    --screna-font: 'Inter', 'Poppins', var(--font);

    min-height: 100vh;
    width: 100%;
    background:
      radial-gradient(circle at 50% 0%, rgba(230, 244, 243, 0.85) 0%, rgba(245, 247, 250, 0) 48%),
      var(--screna-page-bg);
    color: var(--screna-text);
    font-family: var(--screna-font);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 2rem 1.25rem;
  }

  .screna-wrapper {
    width: 100%;
    max-width: 440px;
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .login-card,
  .status-card {
    width: 100%;
    background: var(--screna-surface);
    border: 1px solid #e4e9ef;
    border-radius: 16px;
    padding: 2.25rem 2rem;
    box-shadow:
      0 1px 2px rgba(31, 41, 51, 0.04),
      0 12px 32px rgba(31, 41, 51, 0.06);
  }

  .status-card.pending {
    border-top: 4px solid var(--screna-warn);
  }

  .status-card.rejected {
    border-top: 4px solid var(--screna-error);
  }

  .brand-header {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.9rem;
    margin-bottom: 1.6rem;
    text-align: center;
  }

  .brand-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.65rem;
  }

  .brand-mark {
    width: 38px;
    height: 38px;
    flex-shrink: 0;
    border-radius: 10px;
    background: var(--screna-accent-bg);
    display: grid;
    place-items: center;
    padding: 3px;
  }

  .brand-mark svg {
    width: 32px;
    height: 32px;
    display: block;
  }

  .brand-name {
    font-size: 1.4rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--screna-text);
    line-height: 1;
  }

  .brand-header h1,
  .status-card h1 {
    margin: 0;
    font-size: 1.35rem;
    font-weight: 700;
    color: var(--screna-text);
    letter-spacing: -0.015em;
    font-family: var(--screna-font);
  }

  .status-card h1 {
    margin-bottom: 0.4rem;
  }

  .status-desc {
    margin: 0 0 1.25rem;
    font-size: 0.9rem;
    line-height: 1.52;
    color: var(--screna-text-secondary);
  }

  .login-form {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
  }

  .error-banner,
  .success-banner {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    padding: 0.85rem 0.95rem;
    border-radius: 10px;
    font-size: 0.88rem;
    font-weight: 600;
    line-height: 1.45;
  }

  .error-banner {
    background: var(--screna-error-bg);
    border: 1px solid #f5c6cb;
    color: var(--screna-error);
  }

  .success-banner {
    background: var(--screna-ok-bg);
    border: 1px solid #c8e6c9;
    color: var(--screna-ok);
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
    gap: 0.4rem;
  }

  .label-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .field-label {
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--screna-text);
  }

  .inline-link {
    font-size: 0.84rem;
    font-weight: 600;
    color: var(--screna-primary);
    text-decoration: none;
  }

  .inline-link:hover {
    color: var(--screna-primary-hover);
    text-decoration: underline;
  }

  .inline-link.strong {
    font-weight: 700;
  }

  .field-input {
    width: 100%;
    min-height: 46px;
    padding: 0.65rem 0.9rem;
    border: 1.5px solid var(--screna-border);
    border-radius: 10px;
    background: var(--screna-surface);
    color: var(--screna-text);
    font: 400 0.95rem/1.4 var(--screna-font);
    transition:
      border-color 0.15s ease,
      box-shadow 0.15s ease;
  }

  .field-input::placeholder {
    color: #9aa5b1;
  }

  .field-input:hover:not(:disabled) {
    border-color: #b7c4d0;
  }

  .field-input:focus {
    outline: none;
    border-color: var(--screna-primary);
    box-shadow: 0 0 0 3px rgba(14, 124, 123, 0.16);
  }

  .field-input.has-error {
    border-color: var(--screna-error);
    background: #fffafa;
  }

  .field-input:disabled {
    background: #f5f7fa;
    color: var(--screna-text-secondary);
    cursor: not-allowed;
  }

  .file-input {
    font: 400 0.86rem var(--screna-font);
    color: var(--screna-text-secondary);
    padding: 0.55rem 0.7rem;
    border: 1.5px dashed #cbd5e1;
    border-radius: 10px;
    background: #f8fafc;
  }

  .file-picked {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--screna-primary);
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
    border-radius: 8px;
    background: transparent;
    color: var(--screna-text-secondary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition:
      color 0.15s ease,
      background-color 0.15s ease;
  }

  .eye-btn:hover:not(:disabled) {
    color: var(--screna-primary);
    background: var(--screna-accent-bg);
  }

  .eye-btn svg {
    width: 20px;
    height: 20px;
  }

  .field-error {
    margin: 0;
    font-size: 0.82rem;
    font-weight: 500;
    color: var(--screna-error);
    line-height: 1.4;
  }

  .submit-btn {
    margin-top: 0.2rem;
    width: 100%;
    min-height: 48px;
    border: none;
    border-radius: 10px;
    background: var(--screna-primary);
    color: #ffffff;
    font: 600 0.96rem/1 var(--screna-font);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.55rem;
    cursor: pointer;
    transition: background-color 0.15s ease;
  }

  .submit-btn:hover:not(:disabled) {
    background: var(--screna-primary-hover);
  }

  .submit-btn:active:not(:disabled) {
    background: var(--screna-primary-active);
  }

  .submit-btn:disabled {
    background: #6da8a7;
    cursor: not-allowed;
  }

  .secondary-btn {
    width: 100%;
    min-height: 44px;
    border: 1.5px solid var(--screna-border);
    border-radius: 10px;
    background: #ffffff;
    color: var(--screna-text);
    font: 600 0.9rem/1 var(--screna-font);
    cursor: pointer;
  }

  .secondary-btn:hover:not(:disabled) {
    background: #f5f7fa;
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

  .switch-row {
    margin: 0.15rem 0 0;
    text-align: center;
    font-size: 0.86rem;
    color: var(--screna-text-secondary);
  }

  /* Layar Status STR */
  .status-icon {
    width: 48px;
    height: 48px;
    border-radius: 12px;
    display: grid;
    place-items: center;
    margin-bottom: 1rem;
  }

  .status-icon svg {
    width: 26px;
    height: 26px;
  }

  .status-icon.pending {
    background: var(--screna-warn-bg);
    color: var(--screna-warn);
  }

  .status-icon.rejected {
    background: var(--screna-error-bg);
    color: var(--screna-error);
  }

  .status-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.24rem 0.68rem;
    border-radius: 999px;
    font-size: 0.76rem;
    font-weight: 700;
    margin-bottom: 0.65rem;
  }

  .status-pill.pending {
    background: var(--screna-warn-bg);
    color: #9a5b00;
    border: 1px solid #f7d794;
  }

  .status-pill.rejected {
    background: var(--screna-error-bg);
    color: var(--screna-error);
    border: 1px solid #f5c6cb;
  }

  .info-box {
    margin: 0 0 1.4rem;
    padding: 0.95rem 1.05rem;
    border-radius: 12px;
    background: #fffcf5;
    border: 1px solid #f5e2ba;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem 1rem;
  }

  .info-box dt {
    font-size: 0.74rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
    margin-bottom: 0.12rem;
  }

  .info-box dd {
    margin: 0;
    font-size: 0.86rem;
    font-weight: 600;
    color: var(--screna-text);
    word-break: break-word;
  }

  .info-box dd.mono {
    font-family: var(--font-mono);
    font-size: 0.8rem;
  }

  .reason-box {
    background: var(--screna-error-bg);
    border: 1px solid #f5c6cb;
    border-radius: 12px;
    padding: 0.9rem 1rem;
    margin-bottom: 1.35rem;
    color: #8f1d1d;
    font-size: 0.87rem;
  }

  .reason-box strong {
    display: block;
    margin-bottom: 0.25rem;
    color: var(--screna-error);
  }

  .reason-box p {
    margin: 0;
    line-height: 1.5;
  }

  .action-stack {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }

  .action-row {
    display: grid;
    grid-template-columns: 1fr 1.4fr;
    gap: 0.65rem;
  }

  /* Akun demo */
  .demo-acc {
    background: var(--screna-surface);
    border: 1px solid #e4e9ef;
    border-radius: 14px;
    box-shadow: 0 2px 10px rgba(31, 41, 51, 0.04);
  }

  .demo-acc > summary {
    cursor: pointer;
    list-style: none;
    padding: 0.95rem 1.25rem;
    font-size: 0.94rem;
    font-weight: 700;
    color: var(--screna-text);
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-radius: 14px;
  }

  .demo-acc > summary::-webkit-details-marker {
    display: none;
  }

  .demo-acc > summary::after {
    content: '';
    width: 0.5rem;
    height: 0.5rem;
    border-right: 2px solid var(--screna-primary);
    border-bottom: 2px solid var(--screna-primary);
    transform: rotate(45deg) translate(-1px, -2px);
    transition: transform 0.2s ease;
    flex-shrink: 0;
  }

  .demo-acc[open] > summary::after {
    transform: rotate(-135deg) translate(-1px, -2px);
  }

  .demo-body {
    padding: 0 1.25rem 1.15rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .demo-pw {
    margin: 0;
    font-size: 0.85rem;
    color: var(--screna-text-secondary);
  }

  .demo-pw code {
    font-family: var(--font-mono);
    font-size: 0.85em;
    background: var(--screna-accent-bg);
    color: var(--screna-primary);
    padding: 0.12rem 0.45rem;
    border-radius: 6px;
    font-weight: 600;
  }

  .demo-list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .demo-btn {
    width: 100%;
    min-height: 40px;
    padding: 0.52rem 0.85rem;
    border-radius: 9px;
    border: 1.5px solid #c9e2e1;
    background: var(--screna-surface);
    color: var(--screna-primary);
    font: 600 0.84rem/1.2 var(--screna-font);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    cursor: pointer;
    transition:
      background-color 0.15s ease,
      border-color 0.15s ease,
      color 0.15s ease;
  }

  .demo-btn:hover:not(:disabled) {
    background: var(--screna-accent-bg);
    border-color: var(--screna-primary);
    color: var(--screna-primary-hover);
  }

  .demo-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .demo-tag {
    font-size: 0.72rem;
    font-weight: 700;
    padding: 0.16rem 0.5rem;
    border-radius: 999px;
    flex-shrink: 0;
  }

  .demo-tag.admin {
    background: #eef2f6;
    color: #334e68;
  }

  .demo-tag.verified {
    background: var(--screna-ok-bg);
    color: var(--screna-ok);
  }

  .demo-tag.pending {
    background: var(--screna-warn-bg);
    color: #9a5b00;
  }

  .demo-tag.rejected {
    background: var(--screna-error-bg);
    color: var(--screna-error);
  }

  @media (max-width: 480px) {
    .screna-shell {
      padding: 1.25rem 1rem;
    }
    .login-card,
    .status-card {
      padding: 1.75rem 1.35rem;
      border-radius: 14px;
    }
    .info-box {
      grid-template-columns: 1fr;
    }
  }
</style>
