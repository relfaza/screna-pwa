<script lang="ts">
  import type { UserProfile } from '../../shared/types';
  import { api, errorMessage } from '../lib/api';
  import { session, setUser } from '../lib/session.svelte';

  const u = session.user!;
  let nama = $state(u.nama);
  let noHp = $state(u.noHp ?? '');
  let tahunLahir = $state(u.tahunLahir ? String(u.tahunLahir) : '');
  let msg = $state<{ kind: 'ok' | 'danger'; text: string } | null>(null);
  let busy = $state(false);

  async function save(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    msg = null;
    try {
      const updated = await api.patch<UserProfile>('/api/users/me', {
        nama,
        noHp,
        tahunLahir: tahunLahir ? Number(tahunLahir) : null,
      });
      setUser(updated);
      msg = { kind: 'ok', text: 'Profil staf berhasil disimpan.' };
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
      <h1 style="margin:0">Profil Staf</h1>
      <span class="badge">{u.peran === 'admin' ? 'Admin' : 'Ahli Pakar'}</span>
    </div>
    <p class="small muted" style="margin:0">{u.email}</p>

    {#if u.peran === 'dokter'}
      <div class="alert info small">
        STR <code>{u.nomorStr}</code> &bull; {u.spesialisasi} &bull; {u.instansi}
        <span class="badge {verifClass[u.statusVerifikasi ?? 'PENDING']}">{u.statusVerifikasi}</span>
      </div>
    {/if}

    <label class="field">Nama Lengkap <input type="text" required bind:value={nama} /></label>
    <div class="grid">
      <label class="field">No. HP <input type="tel" bind:value={noHp} /></label>
      <label class="field">Tahun Lahir <input type="text" inputmode="numeric" maxlength="4" bind:value={tahunLahir} /></label>
    </div>

    {#if msg}<div class="alert {msg.kind}">{msg.text}</div>{/if}
    <div><button class="btn" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan Perubahan'}</button></div>
  </form>
</div>
