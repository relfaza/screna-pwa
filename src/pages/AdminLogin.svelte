<script lang="ts">
  import { errorMessage } from '../lib/api';
  import { loginAdmin, saveLastAdminAudit, validateAdminIdentity } from '../lib/adminAuth';
  import { go } from '../lib/router.svelte';
  import { session, setAuth } from '../lib/session.svelte';

  let identitas = $state('');
  let password = $state('');
  let showPassword = $state(false);
  let busy = $state(false);

  let identityError = $state<string | null>(null);
  let passwordError = $state<string | null>(null);
  let formError = $state<string | null>(null);

  const demoAccounts = [
    { label: 'Pakar terverifikasi — dr. Sari', identitas: 'sari@healio.id' },
    { label: 'Pakar menunggu verifikasi — dr. Hendra', identitas: 'hendra@healio.id' },
    { label: 'Admin sistem', identitas: 'admin@healio.id' },
  ];

  $effect(() => {
    if (!session.ready || !session.user) return;
    if (session.user.peran === 'admin') go('/admin/dasbor');
    else if (session.user.peran === 'dokter') go('/kb');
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

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    formError = null;

    const idErr = validateAdminIdentity(identitas);
    const pwErr = password.length === 0 ? 'Kata sandi wajib diisi.' : null;
    identityError = idErr;
    passwordError = pwErr;

    if (idErr || pwErr) return;

    busy = true;
    try {
      const res = await loginAdmin(identitas, password);
      if (res.user.peran !== 'admin' && res.user.peran !== 'dokter') {
        formError = 'Email/No. HP atau kata sandi salah';
        return;
      }
      setAuth(res.token, res.user);
      if (res.user.peran === 'admin') {
        saveLastAdminAudit(res.auditLog);
        go('/admin/dasbor');
      } else {
        go('/kb');
      }
    } catch (err) {
      formError = errorMessage(err);
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head>
  <title>Login — Screna</title>
</svelte:head>

<div class="screna-shell">
  <div class="screna-wrapper">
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
            placeholder="admin@healio.id atau 0811000001"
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
          <label class="field-label" for="admin-password">Kata Sandi</label>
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
              {account.label}
            </button>
          {/each}
        </div>
      </div>
    </details>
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
    max-width: 420px;
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .login-card {
    width: 100%;
    background: var(--screna-surface);
    border: 1px solid #e4e9ef;
    border-radius: 16px;
    padding: 2.25rem 2rem;
    box-shadow:
      0 1px 2px rgba(31, 41, 51, 0.04),
      0 12px 32px rgba(31, 41, 51, 0.06);
  }

  .brand-header {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.9rem;
    margin-bottom: 1.75rem;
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

  .brand-header h1 {
    margin: 0;
    font-size: 1.3rem;
    font-weight: 700;
    color: var(--screna-text);
    letter-spacing: -0.015em;
    font-family: var(--screna-font);
  }

  .login-form {
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .error-banner {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    padding: 0.85rem 0.95rem;
    border-radius: 10px;
    background: var(--screna-error-bg);
    border: 1px solid #f5c6cb;
    color: var(--screna-error);
    font-size: 0.9rem;
    font-weight: 600;
    line-height: 1.45;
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

  .field-label {
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--screna-text);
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

  .field-input.has-error:focus {
    box-shadow: 0 0 0 3px rgba(198, 40, 40, 0.14);
  }

  .field-input:disabled {
    background: #f5f7fa;
    color: var(--screna-text-secondary);
    cursor: not-allowed;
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

  .eye-btn:focus-visible {
    outline: none;
    box-shadow: 0 0 0 2.5px var(--screna-primary);
  }

  .eye-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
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
    margin-top: 0.35rem;
    width: 100%;
    min-height: 48px;
    border: none;
    border-radius: 10px;
    background: var(--screna-primary);
    color: #ffffff;
    font: 600 0.98rem/1 var(--screna-font);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.55rem;
    cursor: pointer;
    transition:
      background-color 0.15s ease,
      transform 0.08s ease;
  }

  .submit-btn:hover:not(:disabled) {
    background: var(--screna-primary-hover);
  }

  .submit-btn:active:not(:disabled) {
    background: var(--screna-primary-active);
    transform: translateY(0.5px);
  }

  .submit-btn:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px #ffffff, 0 0 0 5.5px var(--screna-primary);
  }

  .submit-btn:disabled {
    background: #6da8a7;
    cursor: not-allowed;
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
    border: 1px solid #e4e9ef;
    border-radius: 14px;
    box-shadow: 0 2px 10px rgba(31, 41, 51, 0.04);
  }

  .demo-acc > summary {
    cursor: pointer;
    list-style: none;
    padding: 0.95rem 1.25rem;
    font-size: 0.95rem;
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
    font-size: 0.86rem;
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
    gap: 0.55rem;
  }

  .demo-btn {
    width: 100%;
    min-height: 40px;
    padding: 0.55rem 0.9rem;
    border-radius: 9px;
    border: 1.5px solid #c9e2e1;
    background: var(--screna-surface);
    color: var(--screna-primary);
    font: 600 0.88rem/1.2 var(--screna-font);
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

  @media (max-width: 480px) {
    .screna-shell {
      padding: 1.25rem 1rem;
    }
    .login-card {
      padding: 1.75rem 1.35rem;
      border-radius: 14px;
    }
  }
</style>
