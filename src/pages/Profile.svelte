<script lang="ts">
  import type { UserProfile } from '../../shared/types';
  import { isVulnerableByAge } from '../../shared/complaints';
  import { api, errorMessage } from '../lib/api';
  import { session, setUser } from '../lib/session.svelte';

  const u = session.user!;
  let nama = $state(u.nama);
  let noHp = $state(u.noHp ?? '');
  let tahunLahir = $state(u.tahunLahir ? String(u.tahunLahir) : '');
  let rentan = $state(u.kelompokRentanManual);
  let pengingat = $state(u.pengingatAktif);
  let msg = $state<{ kind: 'ok' | 'danger'; text: string } | null>(null);
  let busy = $state(false);

  const ageVulnerable = $derived(isVulnerableByAge(tahunLahir ? Number(tahunLahir) : null));

  async function save(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    msg = null;
    try {
      const updated = await api.patch<UserProfile>('/api/users/me', {
        nama,
        noHp,
        tahunLahir: tahunLahir ? Number(tahunLahir) : null,
        kelompokRentanManual: rentan,
        pengingatAktif: pengingat,
      });
      setUser(updated);
      msg = { kind: 'ok', text: 'Profil tersimpan.' };
    } catch (err) {
      msg = { kind: 'danger', text: errorMessage(err) };
    } finally {
      busy = false;
    }
  }

  const verifClass: Record<string, string> = { VERIFIED: 'green', PENDING: 'amber', REJECTED: 'red' };
</script>

<div class="container narrow">
  <form class="card stack" onsubmit={save}>
    <div class="row between">
      <h1 style="margin:0">Profil</h1>
      <span class="badge">{u.peran}</span>
    </div>
    <p class="small muted" style="margin:0">{u.email}</p>

    {#if u.peran === 'dokter'}
      <div class="alert info small">
        STR <code>{u.nomorStr}</code> · {u.spesialisasi} · {u.instansi}
        <span class="badge {verifClass[u.statusVerifikasi ?? 'PENDING']}">{u.statusVerifikasi}</span>
      </div>
    {/if}

    <label class="field">Nama <input type="text" required bind:value={nama} /></label>
    <div class="grid">
      <label class="field">No. HP <input type="tel" bind:value={noHp} /></label>
      <label class="field">Tahun lahir <input type="text" inputmode="numeric" maxlength="4" bind:value={tahunLahir} /></label>
    </div>

    {#if u.peran === 'pasien'}
      <label class="check">
        <input type="checkbox" bind:checked={rentan} />
        <span>
          Saya termasuk kelompok rentan (hamil, penyakit kronis, daya tahan tubuh rendah).
          {#if ageVulnerable}<br /><span class="small muted">Usia Anda sudah otomatis termasuk kelompok rentan.</span>{/if}
        </span>
      </label>
      <label class="check">
        <input type="checkbox" bind:checked={pengingat} />
        <span>Aktifkan pengingat cek ulang (T2: 12 jam, T3: 24 jam setelah skrining).</span>
      </label>
    {/if}

    {#if msg}<div class="alert {msg.kind}">{msg.text}</div>{/if}
    <div><button class="btn" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button></div>
  </form>
</div>
