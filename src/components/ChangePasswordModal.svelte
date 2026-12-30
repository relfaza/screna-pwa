<script lang="ts">
  import { errorMessage } from '../lib/api';
  import { changeOwnPassword } from '../lib/adminAuth';
  import { setAuth } from '../lib/session.svelte';

  interface Props {
    open: boolean;
    onClose: () => void;
    onSuccess?: (message: string) => void;
  }

  let { open, onClose, onSuccess }: Props = $props();

  let passwordLama = $state('');
  let passwordBaru = $state('');
  let konfirmasi = $state('');
  let showPass = $state(false);
  let busy = $state(false);
  let error = $state<string | null>(null);

  function resetAndClose() {
    if (busy) return;
    passwordLama = '';
    passwordBaru = '';
    konfirmasi = '';
    error = null;
    onClose();
  }

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    error = null;

    if (!passwordLama) {
      error = 'Kata sandi saat ini wajib diisi.';
      return;
    }
    if (passwordBaru.length < 8) {
      error = 'Kata sandi baru minimal 8 karakter.';
      return;
    }
    if (!/[A-Za-z]/.test(passwordBaru) || !/\d/.test(passwordBaru)) {
      error = 'Kata sandi baru harus memuat huruf dan angka.';
      return;
    }
    if (passwordBaru !== konfirmasi) {
      error = 'Konfirmasi kata sandi baru tidak sama.';
      return;
    }

    busy = true;
    try {
      const res = await changeOwnPassword({
        passwordLama,
        passwordBaru,
        konfirmasiPassword: konfirmasi,
      });
      setAuth(res.token, res.user);
      passwordLama = '';
      passwordBaru = '';
      konfirmasi = '';
      onSuccess?.('Kata sandi akun berhasil diperbarui.');
      onClose();
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = false;
    }
  }
</script>

{#if open}
  <div
    class="pw-overlay"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) resetAndClose();
    }}
  >
    <div class="pw-modal" role="dialog" aria-modal="true" aria-labelledby="pw-modal-title">
      <div class="pw-head">
        <div>
          <h3 id="pw-modal-title">Ubah Kata Sandi</h3>
          <p class="pw-sub">Gunakan minimal 8 karakter kombinasi huruf dan angka.</p>
        </div>
        <button type="button" class="pw-x" aria-label="Tutup dialog" disabled={busy} onclick={resetAndClose}>
          &times;
        </button>
      </div>

      {#if error}
        <div class="pw-error" role="alert">{error}</div>
      {/if}

      <form class="pw-form" novalidate onsubmit={handleSubmit}>
        <label class="pw-field">
          <span>Kata Sandi Saat Ini</span>
          <input
            type={showPass ? 'text' : 'password'}
            autocomplete="current-password"
            placeholder="Masukkan kata sandi saat ini"
            bind:value={passwordLama}
            disabled={busy}
          />
        </label>

        <label class="pw-field">
          <span>Kata Sandi Baru</span>
          <input
            type={showPass ? 'text' : 'password'}
            autocomplete="new-password"
            placeholder="Minimal 8 karakter, huruf dan angka"
            bind:value={passwordBaru}
            disabled={busy}
          />
        </label>

        <label class="pw-field">
          <span>Konfirmasi Kata Sandi Baru</span>
          <input
            type={showPass ? 'text' : 'password'}
            autocomplete="new-password"
            placeholder="Ulangi kata sandi baru"
            bind:value={konfirmasi}
            disabled={busy}
          />
        </label>

        <label class="pw-toggle">
          <input type="checkbox" bind:checked={showPass} disabled={busy} />
          <span>Tampilkan kata sandi</span>
        </label>

        <div class="pw-actions">
          <button type="button" class="btn-sec" disabled={busy} onclick={resetAndClose}>Batal</button>
          <button type="submit" class="btn-pri" disabled={busy}>
            {busy ? 'Menyimpan...' : 'Simpan Sandi Baru'}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}

<style>
  .pw-overlay {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.45);
    backdrop-filter: blur(8px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1.25rem;
    z-index: 70;
  }

  .pw-modal {
    width: 100%;
    max-width: 430px;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 22px;
    padding: 1.5rem;
    box-shadow: 0 24px 56px rgba(15, 23, 42, 0.25);
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .pw-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
  }

  .pw-head h3 {
    margin: 0 0 0.2rem;
    font-size: 1.1rem;
    font-weight: 700;
    color: var(--screna-text);
  }

  .pw-sub {
    margin: 0;
    font-size: 0.84rem;
    color: var(--screna-text-secondary);
  }

  .pw-x {
    border: none;
    background: transparent;
    color: var(--screna-text-secondary);
    font-size: 1.45rem;
    line-height: 1;
    cursor: pointer;
    padding: 0.1rem 0.3rem;
    border-radius: 8px;
  }

  .pw-x:hover {
    background: var(--screna-surface-2);
    color: var(--screna-text);
  }

  .pw-error {
    padding: 0.78rem 0.95rem;
    border-radius: 12px;
    background: var(--t1-latar);
    border: 1px solid var(--t1-garis);
    color: var(--t1-teks);
    font-size: 0.85rem;
    font-weight: 600;
  }

  .pw-form {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .pw-field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--screna-text);
  }

  .pw-toggle {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.84rem;
    color: var(--screna-text-secondary);
    cursor: pointer;
  }

  .pw-toggle input {
    width: 17px;
    height: 17px;
    min-height: auto;
    accent-color: var(--screna-primary);
  }

  .pw-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.65rem;
    margin-top: 0.35rem;
  }

  .btn-sec {
    padding: 0.6rem 1.05rem;
    border-radius: 999px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
    font: 600 0.86rem var(--screna-font);
    cursor: pointer;
  }

  .btn-sec:hover:not(:disabled) {
    background: var(--screna-surface-2);
  }

  .btn-pri {
    padding: 0.6rem 1.2rem;
    border-radius: 999px;
    border: none;
    background: var(--screna-primary);
    color: #ffffff;
    font: 600 0.86rem var(--screna-font);
    cursor: pointer;
    transition: background-color 0.15s ease, transform 0.12s ease;
  }

  .btn-pri:hover:not(:disabled) {
    background: var(--screna-primary-hover);
  }

  .btn-pri:active:not(:disabled) {
    transform: scale(0.98);
  }

  .btn-pri:disabled,
  .btn-sec:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
</style>
