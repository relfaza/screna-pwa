<script lang="ts">
  import { errorMessage } from '../lib/api';
  import {
    registerPakar,
    setPakarFlash,
    validatePakarEmail,
    validatePakarPassword,
    validatePakarPhone,
    validatePakarStr,
  } from '../lib/pakarAuth';
  import { go } from '../lib/router.svelte';

  let nama = $state('');
  let email = $state('');
  let noHp = $state('');
  let tanggalLahir = $state('');
  let jenisKelamin = $state<'L' | 'P'>('L');
  let password = $state('');
  let konfirmasiPassword = $state('');
  let showPassword = $state(false);

  let nomorStr = $state('');
  let spesialisasi = $state('Dokter Umum');
  let instansi = $state('');
  let dokumenStrNama = $state('');
  let dokumenStrSizeLabel = $state('');
  let setujuKebijakanPrivasi = $state(false);

  let busy = $state(false);
  let formError = $state<string | null>(null);
  let fieldErrors = $state<Record<string, string>>({});

  function clearField(key: string) {
    if (fieldErrors[key]) {
      const next = { ...fieldErrors };
      delete next[key];
      fieldErrors = next;
    }
    if (formError) formError = null;
  }

  function handleFileChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    clearField('dokumenStrNama');
    if (!file) {
      dokumenStrNama = '';
      dokumenStrSizeLabel = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      fieldErrors = { ...fieldErrors, dokumenStrNama: 'Ukuran dokumen STR maksimal 5 MB.' };
      input.value = '';
      dokumenStrNama = '';
      dokumenStrSizeLabel = '';
      return;
    }
    dokumenStrNama = file.name;
    dokumenStrSizeLabel = `${Math.max(1, Math.round(file.size / 1024))} KB`;
  }

  function validateForm(): boolean {
    const errs: Record<string, string> = {};
    if (nama.trim().length < 2) errs.nama = 'Nama lengkap wajib diisi (minimal 2 karakter).';
    const emailErr = validatePakarEmail(email);
    if (emailErr) errs.email = emailErr;
    const hpErr = validatePakarPhone(noHp);
    if (hpErr) errs.noHp = hpErr;
    if (!tanggalLahir) errs.tanggalLahir = 'Tanggal lahir wajib diisi.';
    const pwErr = validatePakarPassword(password);
    if (pwErr) errs.password = pwErr;
    if (!konfirmasiPassword) errs.konfirmasiPassword = 'Konfirmasi kata sandi wajib diisi.';
    else if (konfirmasiPassword !== password) errs.konfirmasiPassword = 'Konfirmasi kata sandi tidak sama.';

    const strErr = validatePakarStr(nomorStr);
    if (strErr) errs.nomorStr = strErr;
    if (spesialisasi.trim().length < 2) errs.spesialisasi = 'Spesialisasi wajib diisi.';
    if (instansi.trim().length < 2) errs.instansi = 'Fasilitas kesehatan wajib diisi.';
    if (!dokumenStrNama.trim()) errs.dokumenStrNama = 'Dokumen verifikasi STR wajib diunggah (PDF, JPG, atau PNG).';
    if (!setujuKebijakanPrivasi) {
      errs.setujuKebijakanPrivasi = 'Anda wajib menyetujui kebijakan privasi Screna.';
    }

    fieldErrors = errs;
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    formError = null;
    if (!validateForm()) return;

    busy = true;
    try {
      const res = await registerPakar({
        nama: nama.trim(),
        email: email.trim().toLowerCase(),
        noHp: noHp.trim(),
        tanggalLahir,
        jenisKelamin,
        password,
        konfirmasiPassword,
        nomorStr: nomorStr.trim(),
        spesialisasi: spesialisasi.trim(),
        instansi: instansi.trim(),
        dokumenStrNama: dokumenStrNama.trim(),
        setujuKebijakanPrivasi,
      });
      setPakarFlash(res.message);
      go('/');
    } catch (err) {
      formError = errorMessage(err);
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head>
  <title>Registrasi Pakar — Screna Pakar Portal</title>
</svelte:head>

<div class="pakar-shell">
  <div class="pakar-wrapper">
    <section class="register-card" aria-labelledby="pakar-reg-title">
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

        <div class="heading-group">
          <h1 id="pakar-reg-title">Registrasi Akun Pakar</h1>
          <p class="subtitle">
            Lengkapi data akun dan kredensial STR dokter. Akun akan diverifikasi terlebih dahulu oleh Admin Screna.
          </p>
        </div>
      </header>

      <form class="reg-form" novalidate onsubmit={handleSubmit}>
        {#if formError}
          <div class="banner danger" role="alert" aria-live="assertive">
            <span>{formError}</span>
          </div>
        {/if}

        <fieldset class="section-group">
          <legend>Data Akun</legend>

          <div class="grid-2">
            <div class="form-field span-2">
              <label class="field-label" for="reg-nama">Nama Lengkap (beserta gelar)</label>
              <input
                id="reg-nama"
                class="field-input"
                class:has-error={Boolean(fieldErrors.nama)}
                type="text"
                placeholder="dr. Dimas Pratama, Sp.PD"
                bind:value={nama}
                oninput={() => clearField('nama')}
                disabled={busy}
              />
              {#if fieldErrors.nama}<p class="field-error">{fieldErrors.nama}</p>{/if}
            </div>

            <div class="form-field">
              <label class="field-label" for="reg-email">Email</label>
              <input
                id="reg-email"
                class="field-input"
                class:has-error={Boolean(fieldErrors.email)}
                type="email"
                placeholder="dokter@screna.id"
                bind:value={email}
                oninput={() => clearField('email')}
                disabled={busy}
              />
              {#if fieldErrors.email}<p class="field-error">{fieldErrors.email}</p>{/if}
            </div>

            <div class="form-field">
              <label class="field-label" for="reg-hp">Nomor HP</label>
              <input
                id="reg-hp"
                class="field-input"
                class:has-error={Boolean(fieldErrors.noHp)}
                type="tel"
                placeholder="081234567890"
                bind:value={noHp}
                oninput={() => clearField('noHp')}
                disabled={busy}
              />
              {#if fieldErrors.noHp}<p class="field-error">{fieldErrors.noHp}</p>{/if}
            </div>

            <div class="form-field">
              <label class="field-label" for="reg-dob">Tanggal Lahir</label>
              <input
                id="reg-dob"
                class="field-input"
                class:has-error={Boolean(fieldErrors.tanggalLahir)}
                type="date"
                bind:value={tanggalLahir}
                oninput={() => clearField('tanggalLahir')}
                disabled={busy}
              />
              {#if fieldErrors.tanggalLahir}<p class="field-error">{fieldErrors.tanggalLahir}</p>{/if}
            </div>

            <div class="form-field">
              <label class="field-label" for="reg-jk">Jenis Kelamin</label>
              <select id="reg-jk" class="field-input" bind:value={jenisKelamin} disabled={busy}>
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </div>

            <div class="form-field">
              <label class="field-label" for="reg-pw">Kata Sandi</label>
              <div class="password-wrap">
                <input
                  id="reg-pw"
                  class="field-input password-input"
                  class:has-error={Boolean(fieldErrors.password)}
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Min. 8 karakter (huruf & angka)"
                  bind:value={password}
                  oninput={() => clearField('password')}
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
              {#if fieldErrors.password}<p class="field-error">{fieldErrors.password}</p>{/if}
            </div>

            <div class="form-field">
              <label class="field-label" for="reg-pw2">Konfirmasi Kata Sandi</label>
              <input
                id="reg-pw2"
                class="field-input"
                class:has-error={Boolean(fieldErrors.konfirmasiPassword)}
                type={showPassword ? 'text' : 'password'}
                placeholder="Ulangi kata sandi"
                bind:value={konfirmasiPassword}
                oninput={() => clearField('konfirmasiPassword')}
                disabled={busy}
              />
              {#if fieldErrors.konfirmasiPassword}<p class="field-error">{fieldErrors.konfirmasiPassword}</p>{/if}
            </div>
          </div>
        </fieldset>

        <fieldset class="section-group">
          <legend>Data Klinis Pakar (STR)</legend>

          <div class="grid-2">
            <div class="form-field span-2">
              <label class="field-label" for="reg-str">Nomor STR</label>
              <input
                id="reg-str"
                class="field-input"
                class:has-error={Boolean(fieldErrors.nomorStr)}
                type="text"
                placeholder="31.1.1.100.4.24.209184"
                bind:value={nomorStr}
                oninput={() => clearField('nomorStr')}
                disabled={busy}
              />
              {#if fieldErrors.nomorStr}<p class="field-error">{fieldErrors.nomorStr}</p>{/if}
            </div>

            <div class="form-field">
              <label class="field-label" for="reg-spes">Spesialisasi</label>
              <input
                id="reg-spes"
                class="field-input"
                class:has-error={Boolean(fieldErrors.spesialisasi)}
                type="text"
                placeholder="Dokter Umum / Sp.PD"
                bind:value={spesialisasi}
                oninput={() => clearField('spesialisasi')}
                disabled={busy}
              />
              {#if fieldErrors.spesialisasi}<p class="field-error">{fieldErrors.spesialisasi}</p>{/if}
            </div>

            <div class="form-field">
              <label class="field-label" for="reg-faskes">Fasilitas Kesehatan</label>
              <input
                id="reg-faskes"
                class="field-input"
                class:has-error={Boolean(fieldErrors.instansi)}
                type="text"
                placeholder="RSUD / Klinik / Puskesmas"
                bind:value={instansi}
                oninput={() => clearField('instansi')}
                disabled={busy}
              />
              {#if fieldErrors.instansi}<p class="field-error">{fieldErrors.instansi}</p>{/if}
            </div>

            <div class="form-field span-2">
              <label class="field-label" for="reg-file">Unggah Dokumen Verifikasi STR (PDF/JPG/PNG, maks. 5 MB)</label>
              <input
                id="reg-file"
                class="file-input"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onchange={handleFileChange}
                disabled={busy}
              />
              {#if dokumenStrNama}
                <span class="file-picked">Berkas siap diunggah: {dokumenStrNama} ({dokumenStrSizeLabel})</span>
              {/if}
              {#if fieldErrors.dokumenStrNama}<p class="field-error">{fieldErrors.dokumenStrNama}</p>{/if}
            </div>
          </div>
        </fieldset>

        <div class="consent-box">
          <label class="consent-label">
            <input
              type="checkbox"
              bind:checked={setujuKebijakanPrivasi}
              onchange={() => clearField('setujuKebijakanPrivasi')}
              disabled={busy}
            />
            <span>
              Saya menyetujui <strong>Kebijakan Privasi Screna</strong> (sesuai UU PDP No. 27/2022) serta memahami bahwa
              Screna merupakan alat bantu skrining awal dan bukan pengganti diagnosis medis.
            </span>
          </label>
          {#if fieldErrors.setujuKebijakanPrivasi}
            <p class="field-error">{fieldErrors.setujuKebijakanPrivasi}</p>
          {/if}
        </div>

        <button type="submit" class="submit-btn" disabled={busy} aria-busy={busy}>
          {#if busy}
            <span class="btn-spinner" aria-hidden="true"></span>
            <span>Mendaftarkan Akun...</span>
          {:else}
            <span>Daftar sebagai Pakar</span>
          {/if}
        </button>

        <p class="switch-row">
          Sudah memiliki akun Pakar? <a class="inline-link" href="#/">Kembali ke Login</a>
        </p>
      </form>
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
      radial-gradient(circle at 50% 0%, rgba(230, 244, 243, 0.85) 0%, rgba(245, 247, 250, 0) 40%),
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
    max-width: 660px;
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .register-card {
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
    margin-bottom: 1.5rem;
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

  .heading-group h1 {
    margin: 0 0 0.3rem;
    font-size: 1.45rem;
    font-weight: 700;
    color: var(--screna-text);
    font-family: var(--screna-font);
  }

  .subtitle {
    margin: 0;
    font-size: 0.88rem;
    color: var(--screna-text-secondary);
    line-height: 1.5;
  }

  .reg-form {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .banner.danger {
    padding: 0.85rem 1rem;
    border-radius: 10px;
    background: var(--screna-error-bg);
    border: 1px solid #f5c6cb;
    color: var(--screna-error);
    font-size: 0.87rem;
    font-weight: 600;
  }

  .section-group {
    border: 1px solid #e7edf2;
    border-radius: 12px;
    padding: 1.15rem 1.2rem 1.25rem;
    margin: 0;
    background: #fbfcfd;
  }

  .section-group legend {
    padding: 0 0.45rem;
    font-size: 0.82rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: var(--screna-primary);
  }

  .grid-2 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.95rem 1rem;
  }

  .span-2 {
    grid-column: span 2;
  }

  .form-field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .field-label {
    font-size: 0.84rem;
    font-weight: 600;
    color: var(--screna-text);
  }

  .field-input {
    width: 100%;
    min-height: 44px;
    padding: 0.58rem 0.82rem;
    border: 1.5px solid var(--screna-border);
    border-radius: 9px;
    background: #ffffff;
    color: var(--screna-text);
    font: 400 0.9rem/1.35 var(--screna-font);
  }

  .field-input:focus {
    outline: none;
    border-color: var(--screna-primary);
    box-shadow: 0 0 0 3px rgba(14, 124, 123, 0.14);
  }

  .field-input.has-error {
    border-color: var(--screna-error);
    background: #fffafa;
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
    right: 0.4rem;
    border: none;
    background: var(--screna-accent-bg);
    color: var(--screna-primary);
    border-radius: 6px;
    padding: 0.3rem 0.5rem;
    font: 600 0.74rem var(--screna-font);
    cursor: pointer;
  }

  .file-input {
    font: 400 0.84rem var(--screna-font);
    color: var(--screna-text-secondary);
    padding: 0.55rem 0.7rem;
    border: 1.5px dashed #cbd5e1;
    border-radius: 9px;
    background: #ffffff;
  }

  .file-picked {
    font-size: 0.79rem;
    font-weight: 600;
    color: var(--screna-primary);
  }

  .field-error {
    margin: 0;
    font-size: 0.78rem;
    font-weight: 500;
    color: var(--screna-error);
  }

  .consent-box {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.9rem 1rem;
    border-radius: 10px;
    background: #f8fafc;
    border: 1px solid #e4e9ef;
  }

  .consent-label {
    display: flex;
    align-items: flex-start;
    gap: 0.65rem;
    font-size: 0.84rem;
    line-height: 1.5;
    color: var(--screna-text-secondary);
    cursor: pointer;
  }

  .consent-label input {
    margin-top: 0.2rem;
    width: 18px;
    height: 18px;
    accent-color: var(--screna-primary);
    flex-shrink: 0;
  }

  .submit-btn {
    width: 100%;
    min-height: 46px;
    border: none;
    border-radius: 10px;
    background: var(--screna-primary);
    color: #ffffff;
    font: 600 0.94rem/1 var(--screna-font);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    cursor: pointer;
  }

  .submit-btn:hover:not(:disabled) {
    background: var(--screna-primary-hover);
  }

  .submit-btn:disabled {
    background: #6da8a7;
    cursor: not-allowed;
  }

  .btn-spinner {
    width: 16px;
    height: 16px;
    border: 2px solid rgba(255, 255, 255, 0.35);
    border-top-color: #ffffff;
    border-radius: 50%;
    animation: reg-spin 0.75s linear infinite;
  }

  @keyframes reg-spin {
    to {
      transform: rotate(360deg);
    }
  }

  .switch-row {
    margin: 0;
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

  @media (max-width: 600px) {
    .register-card {
      padding: 1.5rem 1.2rem;
    }

    .grid-2 {
      grid-template-columns: 1fr;
    }

    .span-2 {
      grid-column: span 1;
    }
  }
</style>
