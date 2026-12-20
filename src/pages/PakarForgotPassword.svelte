<script lang="ts">
  import type { OtpChallenge } from '../../shared/api';
  import { errorMessage } from '../lib/api';
  import { formatWibTimestamp } from '../lib/adminOverview';
  import {
    confirmPakarPasswordReset,
    requestPakarPasswordReset,
    setPakarFlash,
    validatePakarEmail,
    validatePakarPassword,
  } from '../lib/pakarAuth';
  import { go } from '../lib/router.svelte';

  let step = $state<1 | 2>(1);
  let email = $state('');
  let challenge = $state<OtpChallenge | null>(null);

  let kode = $state('');
  let passwordBaru = $state('');
  let konfirmasiPassword = $state('');
  let showPassword = $state(false);

  let busy = $state(false);
  let error = $state<string | null>(null);

  async function handleRequestCode(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    const emailErr = validatePakarEmail(email);
    if (emailErr) {
      error = emailErr;
      return;
    }

    busy = true;
    try {
      challenge = await requestPakarPasswordReset(email);
      kode = challenge.kodeUji ?? '';
      step = 2;
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = false;
    }
  }

  async function handleResetSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (!challenge) return;
    error = null;

    if (!/^\d{6}$/.test(kode.trim())) {
      error = 'Masukkan kode reset 6 digit yang dikirim ke email Anda.';
      return;
    }
    const pwErr = validatePakarPassword(passwordBaru);
    if (pwErr) {
      error = pwErr;
      return;
    }
    if (konfirmasiPassword !== passwordBaru) {
      error = 'Konfirmasi kata sandi baru tidak sama.';
      return;
    }

    busy = true;
    try {
      const res = await confirmPakarPasswordReset({
        ref: challenge.ref,
        kode: kode.trim(),
        passwordBaru,
        konfirmasiPassword,
      });
      setPakarFlash(res.message ?? 'Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru.');
      go('/');
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head>
  <title>Lupa Kata Sandi — Screna Pakar Portal</title>
</svelte:head>

<div class="pakar-shell">
  <div class="pakar-wrapper">
    <section class="reset-card" aria-labelledby="pakar-reset-title">
      <header class="brand-header">
        <div class="brand-row">
          <div class="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect width="32" height="32" rx="9" fill="#0E7C7B" />
              <path d="M16 7.5V24.5M7.5 16H24.5" stroke="#FFFFFF" stroke-width="2.75" stroke-linecap="round" />
              <circle cx="23" cy="9" r="2.25" fill="#9CE3DF" />
            </svg>
          </div>
          <div class="brand-text">
            <span class="brand-name">Screna</span>
            <span class="brand-badge">Panel Pakar Klinis</span>
          </div>
        </div>

        <div class="steps-row" aria-label="Tahap pemulihan kata sandi">
          <span class="step-pill" class:active={step === 1} class:done={step === 2}>1. Email &amp; Kode</span>
          <span class="step-sep" aria-hidden="true">&rarr;</span>
          <span class="step-pill" class:active={step === 2}>2. Kata Sandi Baru</span>
        </div>

        <div class="heading-group">
          <h1 id="pakar-reset-title">Lupa Kata Sandi</h1>
          <p class="subtitle">
            {#if step === 1}
              Masukkan alamat email akun Pakar terdaftar untuk menerima kode reset berbatas waktu.
            {:else}
              Masukkan kode reset 6 digit beserta kata sandi baru Anda (minimal 8 karakter, kombinasi huruf dan angka).
            {/if}
          </p>
        </div>
      </header>

      {#if error}
        <div class="banner danger" role="alert">
          <span>{error}</span>
        </div>
      {/if}

      {#if step === 1}
        <form class="reset-form" novalidate onsubmit={handleRequestCode}>
          <div class="form-field">
            <label class="field-label" for="forgot-email">Email Terdaftar</label>
            <input
              id="forgot-email"
              class="field-input"
              type="email"
              autocomplete="email"
              placeholder="dokter@screna.id"
              bind:value={email}
              oninput={() => (error = null)}
              disabled={busy}
            />
          </div>

          <button type="submit" class="submit-btn" disabled={busy}>
            {busy ? 'Mengirim Kode...' : 'Kirim Kode Reset'}
          </button>

          <p class="switch-row">
            Ingat kata sandi Anda? <a class="inline-link" href="#/">Kembali ke Login</a>
          </p>
        </form>
      {:else if challenge}
        <div class="otp-info" role="status">
          <p>
            Kode reset telah dikirim ke <strong>{challenge.dikirimKe}</strong> dan berlaku hingga
            <strong>{formatWibTimestamp(challenge.kedaluwarsa)}</strong>.
          </p>
          {#if challenge.kodeUji}
            <p class="dev-code">
              Simulasi kode reset (mode dev): <code>{challenge.kodeUji}</code>
            </p>
          {/if}
        </div>

        <form class="reset-form" novalidate onsubmit={handleResetSubmit}>
          <div class="form-field">
            <label class="field-label" for="reset-kode">Kode Reset (6 digit)</label>
            <input
              id="reset-kode"
              class="field-input mono"
              type="text"
              inputmode="numeric"
              maxlength="6"
              placeholder="000000"
              bind:value={kode}
              oninput={() => (error = null)}
              disabled={busy}
            />
          </div>

          <div class="form-field">
            <label class="field-label" for="reset-pw1">Kata Sandi Baru</label>
            <div class="password-wrap">
              <input
                id="reset-pw1"
                class="field-input password-input"
                type={showPassword ? 'text' : 'password'}
                placeholder="Min. 8 karakter, huruf & angka"
                bind:value={passwordBaru}
                oninput={() => (error = null)}
                disabled={busy}
              />
              <button
                type="button"
                class="eye-btn"
                onclick={() => (showPassword = !showPassword)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              >
                {showPassword ? 'Tutup' : 'Lihat'}
              </button>
            </div>
          </div>

          <div class="form-field">
            <label class="field-label" for="reset-pw2">Konfirmasi Kata Sandi Baru</label>
            <input
              id="reset-pw2"
              class="field-input"
              type={showPassword ? 'text' : 'password'}
              placeholder="Ulangi kata sandi baru"
              bind:value={konfirmasiPassword}
              oninput={() => (error = null)}
              disabled={busy}
            />
          </div>

          <button type="submit" class="submit-btn" disabled={busy}>
            {busy ? 'Menyimpan...' : 'Perbarui Kata Sandi'}
          </button>

          <button
            type="button"
            class="secondary-btn"
            disabled={busy}
            onclick={() => {
              step = 1;
              error = null;
            }}
          >
            Ubah Email
          </button>
        </form>
      {/if}
    </section>

    <footer class="pakar-footer">
      <p class="disclaimer">Hasil skrining bukan diagnosis medis.</p>
      <p class="portal-name">Screna Pakar Portal</p>
    </footer>
  </div>
</div>

<style>
  .pakar-shell {
    --screna-primary: #0e7c7b;
    --screna-primary-hover: #0b6362;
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

  .pakar-wrapper {
    width: 100%;
    max-width: 450px;
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .reset-card {
    background: var(--screna-surface);
    border: 1px solid #e4e9ef;
    border-radius: 16px;
    padding: 2.15rem 2rem;
    box-shadow:
      0 1px 2px rgba(31, 41, 51, 0.04),
      0 12px 32px rgba(31, 41, 51, 0.06);
  }

  .brand-header {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    margin-bottom: 1.35rem;
  }

  .brand-row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .brand-mark {
    width: 38px;
    height: 38px;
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

  .brand-text {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    flex-wrap: wrap;
  }

  .brand-name {
    font-size: 1.3rem;
    font-weight: 800;
    color: var(--screna-text);
    line-height: 1;
  }

  .brand-badge {
    font-size: 0.74rem;
    font-weight: 700;
    color: var(--screna-primary);
    background: var(--screna-accent-bg);
    padding: 0.24rem 0.6rem;
    border-radius: 999px;
  }

  .steps-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .step-pill {
    font-size: 0.75rem;
    font-weight: 700;
    padding: 0.22rem 0.6rem;
    border-radius: 999px;
    background: #f1f5f9;
    color: #616e7c;
  }

  .step-pill.active {
    background: var(--screna-accent-bg);
    color: var(--screna-primary);
  }

  .step-pill.done {
    background: #e8f5e9;
    color: #2e7d32;
  }

  .step-sep {
    color: #9aa5b1;
    font-size: 0.85rem;
  }

  .heading-group h1 {
    margin: 0 0 0.3rem;
    font-size: 1.42rem;
    font-weight: 700;
    color: var(--screna-text);
    font-family: var(--screna-font);
  }

  .subtitle {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.5;
    color: var(--screna-text-secondary);
  }

  .banner.danger {
    padding: 0.82rem 0.95rem;
    border-radius: 10px;
    background: var(--screna-error-bg);
    border: 1px solid #f5c6cb;
    color: var(--screna-error);
    font-size: 0.86rem;
    font-weight: 600;
    margin-bottom: 1rem;
  }

  .otp-info {
    background: var(--screna-accent-bg);
    border: 1px solid #c5e6e4;
    border-radius: 11px;
    padding: 0.85rem 0.95rem;
    margin-bottom: 1rem;
    font-size: 0.84rem;
    color: var(--screna-text);
  }

  .otp-info p {
    margin: 0;
    line-height: 1.5;
  }

  .dev-code {
    margin-top: 0.45rem !important;
    font-weight: 600;
    color: var(--screna-primary);
  }

  .dev-code code {
    font-family: var(--font-mono);
    background: #ffffff;
    color: var(--screna-primary);
    padding: 0.14rem 0.45rem;
    border-radius: 6px;
    border: 1px solid #b8dfdd;
    font-size: 0.95rem;
    letter-spacing: 0.08em;
  }

  .reset-form {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .form-field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .field-label {
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--screna-text);
  }

  .field-input {
    width: 100%;
    min-height: 45px;
    padding: 0.6rem 0.85rem;
    border: 1.5px solid var(--screna-border);
    border-radius: 10px;
    background: #ffffff;
    color: var(--screna-text);
    font: 400 0.92rem/1.4 var(--screna-font);
  }

  .field-input.mono {
    font-family: var(--font-mono);
    letter-spacing: 0.14em;
    font-weight: 700;
  }

  .field-input:focus {
    outline: none;
    border-color: var(--screna-primary);
    box-shadow: 0 0 0 3px rgba(14, 124, 123, 0.14);
  }

  .password-wrap {
    position: relative;
    display: flex;
    align-items: center;
  }

  .password-input {
    padding-right: 3.6rem;
  }

  .eye-btn {
    position: absolute;
    right: 0.45rem;
    border: none;
    background: var(--screna-accent-bg);
    color: var(--screna-primary);
    border-radius: 6px;
    padding: 0.3rem 0.5rem;
    font: 600 0.74rem var(--screna-font);
    cursor: pointer;
  }

  .submit-btn {
    width: 100%;
    min-height: 46px;
    border: none;
    border-radius: 10px;
    background: var(--screna-primary);
    color: #ffffff;
    font: 600 0.94rem/1 var(--screna-font);
    cursor: pointer;
  }

  .submit-btn:hover:not(:disabled) {
    background: var(--screna-primary-hover);
  }

  .submit-btn:disabled {
    background: #6da8a7;
    cursor: not-allowed;
  }

  .secondary-btn {
    width: 100%;
    min-height: 42px;
    border: 1.5px solid var(--screna-border);
    border-radius: 10px;
    background: #ffffff;
    color: var(--screna-text);
    font: 600 0.88rem/1 var(--screna-font);
    cursor: pointer;
  }

  .secondary-btn:hover:not(:disabled) {
    background: #f5f7fa;
  }

  .switch-row {
    margin: 0.15rem 0 0;
    text-align: center;
    font-size: 0.86rem;
    color: var(--screna-text-secondary);
  }

  .inline-link {
    font-weight: 700;
    color: var(--screna-primary);
    text-decoration: none;
  }

  .inline-link:hover {
    text-decoration: underline;
  }

  .pakar-footer {
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: 0.22rem;
  }

  .pakar-footer p {
    margin: 0 auto;
  }

  .disclaimer {
    font-size: 0.82rem;
    color: var(--screna-text-secondary);
  }

  .portal-name {
    font-size: 0.78rem;
    font-weight: 600;
    color: #7b8794;
  }
</style>
