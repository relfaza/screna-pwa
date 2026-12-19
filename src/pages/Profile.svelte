<script lang="ts">
  import type { UserProfile } from '../../shared/types';
  import { api, errorMessage } from '../lib/api';
  import { session, setUser } from '../lib/session.svelte';

  const u = session.user!;
  let nama = $state(u.nama);
  let noHp = $state(u.noHp ?? '');
  let msg = $state<{ kind: 'ok' | 'danger'; text: string } | null>(null);
  let busy = $state(false);

  async function save(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    msg = null;
    try {
      const updated = await api.patch<UserProfile>('/api/users/me', { nama, noHp });
      setUser(updated);
      msg = { kind: 'ok', text: 'Profil tersimpan.' };
    } catch (err) {
      msg = { kind: 'danger', text: errorMessage(err) };
    } finally {
      busy = false;
    }
  }

  const verifText: Record<string, string> = {
    VERIFIED: 'STR terverifikasi',
    PENDING: 'Menunggu verifikasi admin',
    REJECTED: 'Verifikasi ditolak',
  };
  const verifClass: Record<string, string> = { VERIFIED: 'green', PENDING: 'amber', REJECTED: 'red' };
</script>

<div class="container narrow">
  <form class="card stack" onsubmit={save}>
    <div class="stack tight">
      <h1 style="margin:0">Profil</h1>
      <p class="small muted" style="margin:0">{u.email} · {u.peran === 'dokter' ? 'Pakar' : 'Admin'}</p>
    </div>

    {#if u.peran === 'dokter'}
      <div class="alert info small">
        STR <code>{u.nomorStr}</code> · {u.spesialisasi} · {u.instansi}
        <span class="badge {verifClass[u.statusVerifikasi ?? 'PENDING']}">{verifText[u.statusVerifikasi ?? 'PENDING']}</span>
      </div>
    {/if}

    <label class="field">Nama <input type="text" required bind:value={nama} /></label>
    <label class="field">No. HP <input type="tel" autocomplete="tel" bind:value={noHp} /></label>

    {#if msg}<div class="alert {msg.kind}" role="status">{msg.text}</div>{/if}
    <div><button class="btn" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan profil'}</button></div>
  </form>
</div>
