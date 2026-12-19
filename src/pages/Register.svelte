<script lang="ts">
  import type { AuthResponse, RegisterRequest } from '../../shared/api';
  import { api, errorMessage } from '../lib/api';
  import { homeFor, setAuth } from '../lib/session.svelte';
  import { go } from '../lib/router.svelte';

  let nama = $state('');
  let email = $state('');
  let password = $state('');
  let noHp = $state('');
  let nomorStr = $state('');
  let spesialisasi = $state('Dokter Umum');
  let instansi = $state('');
  let disclaimer = $state(false);
  let error = $state<string | null>(null);
  let busy = $state(false);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    busy = true;
    const body: RegisterRequest = {
      nama,
      email,
      password,
      peran: 'dokter',
      disclaimerDisetujui: disclaimer,
      noHp: noHp || undefined,
      nomorStr,
      spesialisasi,
      instansi,
    };
    try {
      const res = await api.post<AuthResponse>('/api/auth/register', body);
      setAuth(res.token, res.user);
      go(homeFor(res.user));
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = false;
    }
  }
</script>

<div class="container narrow">
  <form class="card stack" onsubmit={submit}>
    <div class="stack tight">
      <h1 style="margin:0">Daftar sebagai pakar</h1>
      <p class="muted" style="margin:0">
        Untuk dokter yang akan menyusun dan memvalidasi basis pengetahuan, serta menerima ringkasan skrining yang
        dibagikan pasien. Pasien mendaftar lewat aplikasi Android.
      </p>
    </div>

    <div class="alert info small">
      Admin memverifikasi nomor STR Anda lebih dulu. Setelah terverifikasi, Anda dapat mengubah draf basis pengetahuan,
      memvalidasi draf pakar lain, dan membuka hasil yang dibagikan pasien.
    </div>

    <label class="field">Nama lengkap dan gelar <input type="text" required autocomplete="name" bind:value={nama} /></label>
    <label class="field">Email <input type="email" required autocomplete="email" bind:value={email} /></label>
    <label class="field">
      Kata sandi <span class="hint">Minimal 8 karakter, mengandung huruf dan angka</span>
      <input type="password" required autocomplete="new-password" bind:value={password} />
    </label>
    <label class="field">No. HP <span class="hint">opsional</span><input type="tel" autocomplete="tel" bind:value={noHp} /></label>
    <label class="field">Nomor STR <input type="text" inputmode="numeric" required bind:value={nomorStr} /></label>
    <div class="grid">
      <label class="field">Spesialisasi <input type="text" bind:value={spesialisasi} /></label>
      <label class="field">Instansi <input type="text" bind:value={instansi} placeholder="Puskesmas / Klinik / RS" /></label>
    </div>

    <label class="check">
      <input type="checkbox" bind:checked={disclaimer} />
      <span>
        Saya memahami bahwa Healio adalah alat bantu skrining awal dan edukasi, <strong>bukan</strong> pengganti
        pemeriksaan tenaga medis, dan setiap perubahan isi klinis yang saya buat akan divalidasi pakar lain.
      </span>
    </label>

    {#if error}<div class="alert danger" role="alert">{error}</div>{/if}
    <button class="btn big block" disabled={busy || !disclaimer}>{busy ? 'Memproses…' : 'Daftar'}</button>
    <p class="small muted center" style="margin:0">Sudah punya akun? <a href="#/masuk">Masuk</a></p>
  </form>
</div>
