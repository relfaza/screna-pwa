<script lang="ts">
  import type { AuthResponse, RegisterRequest } from '../../shared/api';
  import { api, errorMessage } from '../lib/api';
  import { homeFor, setAuth } from '../lib/session.svelte';
  import { go } from '../lib/router.svelte';

  let peran = $state<'pasien' | 'dokter'>('pasien');
  let nama = $state('');
  let email = $state('');
  let password = $state('');
  let noHp = $state('');
  let tahunLahir = $state('');
  let kelompokRentanManual = $state(false);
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
      peran,
      disclaimerDisetujui: disclaimer,
      noHp: noHp || undefined,
      tahunLahir: tahunLahir ? Number(tahunLahir) : undefined,
      kelompokRentanManual: peran === 'pasien' ? kelompokRentanManual : undefined,
      nomorStr: peran === 'dokter' ? nomorStr : undefined,
      spesialisasi: peran === 'dokter' ? spesialisasi : undefined,
      instansi: peran === 'dokter' ? instansi : undefined,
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
    <h1>Daftar akun</h1>
    <div class="tabs" role="tablist">
      <button type="button" role="tab" aria-selected={peran === 'pasien'} class:active={peran === 'pasien'} onclick={() => (peran = 'pasien')}>Pasien</button>
      <button type="button" role="tab" aria-selected={peran === 'dokter'} class:active={peran === 'dokter'} onclick={() => (peran = 'dokter')}>Dokter</button>
    </div>

    <label class="field">Nama lengkap <input type="text" required autocomplete="name" bind:value={nama} /></label>
    <label class="field">Email <input type="email" required autocomplete="email" bind:value={email} /></label>
    <label class="field">
      Kata sandi <span class="hint">Minimal 8 karakter, mengandung huruf dan angka</span>
      <input type="password" required autocomplete="new-password" bind:value={password} />
    </label>
    <div class="grid">
      <label class="field">No. HP <span class="hint">opsional</span><input type="tel" bind:value={noHp} /></label>
      <label class="field">
        Tahun lahir <span class="hint">untuk penilaian kelompok rentan</span>
        <input type="text" inputmode="numeric" maxlength="4" bind:value={tahunLahir} />
      </label>
    </div>

    {#if peran === 'pasien'}
      <label class="check">
        <input type="checkbox" bind:checked={kelompokRentanManual} />
        <span>Saya sedang hamil, memiliki penyakit kronis (diabetes, jantung, ginjal), atau daya tahan tubuh rendah.</span>
      </label>
    {:else}
      <div class="alert info small">
        Akun dokter perlu diverifikasi admin berdasarkan nomor STR sebelum dapat menerima hasil skrining pasien dan
        memvalidasi basis pengetahuan.
      </div>
      <label class="field">Nomor STR <input type="text" inputmode="numeric" required bind:value={nomorStr} /></label>
      <div class="grid">
        <label class="field">Spesialisasi <input type="text" bind:value={spesialisasi} /></label>
        <label class="field">Instansi <input type="text" bind:value={instansi} placeholder="Puskesmas / Klinik / RS" /></label>
      </div>
    {/if}

    <label class="check">
      <input type="checkbox" bind:checked={disclaimer} />
      <span>
        Saya memahami bahwa Healio adalah alat bantu skrining awal dan edukasi, <strong>bukan</strong> pengganti
        pemeriksaan tenaga medis, dan hasilnya bukan diagnosis.
      </span>
    </label>

    {#if error}<div class="alert danger">{error}</div>{/if}
    <button class="btn big block" disabled={busy || !disclaimer}>{busy ? 'Memproses…' : 'Daftar'}</button>
    <p class="small muted center" style="margin:0">Sudah punya akun? <a href="#/masuk">Masuk</a></p>
  </form>
</div>
