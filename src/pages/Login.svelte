<script lang="ts">
  import type { AuthResponse } from '../../shared/api';
  import { api, errorMessage } from '../lib/api';
  import { homeFor, setAuth } from '../lib/session.svelte';
  import { go } from '../lib/router.svelte';

  let email = $state('');
  let password = $state('');
  let error = $state<string | null>(null);
  let busy = $state(false);

  const demo = [
    { label: 'Pasien — Dina (20 thn)', email: 'dina@healio.id' },
    { label: 'Pasien — Pak Budi (62 thn, rentan)', email: 'budi@healio.id' },
    { label: 'Dokter terverifikasi — dr. Sari', email: 'sari@healio.id' },
    { label: 'Dokter menunggu verifikasi — dr. Hendra', email: 'hendra@healio.id' },
    { label: 'Admin sistem', email: 'admin@healio.id' },
  ];

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      const res = await api.post<AuthResponse>('/api/auth/login', { email, password });
      setAuth(res.token, res.user);
      go(homeFor(res.user));
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = false;
    }
  }
</script>

<div class="container narrow stack">
  <form class="card stack" onsubmit={submit}>
    <h1>Masuk</h1>
    <label class="field">
      Email
      <input type="email" autocomplete="email" required bind:value={email} />
    </label>
    <label class="field">
      Kata sandi
      <input type="password" autocomplete="current-password" required bind:value={password} />
    </label>
    {#if error}<div class="alert danger">{error}</div>{/if}
    <button class="btn big block" disabled={busy}>{busy ? 'Memproses…' : 'Masuk'}</button>
    <p class="small muted center" style="margin:0">Belum punya akun? <a href="#/daftar">Daftar</a></p>
  </form>

  <details class="acc">
    <summary>Akun demo (prototipe)</summary>
    <div class="acc-body stack tight">
      <p class="small muted" style="margin:0">Kata sandi semua akun demo: <code>Healio123!</code></p>
      {#each demo as d (d.email)}
        <button
          class="btn secondary sm"
          onclick={() => {
            email = d.email;
            password = 'Healio123!';
          }}>{d.label}</button
        >
      {/each}
    </div>
  </details>
</div>
