<script lang="ts">
  import { untrack } from 'svelte';
  import type { UserProfile } from '../../../shared/types';
  import { api, errorMessage } from '../../lib/api';
  import { getInitials } from '../../lib/adminOverview';
  import { formatAuditWibTime } from '../../lib/adminAuditLog';
  import type { PakarClinicalOverview } from '../../lib/pakarSummaries';
  import { setUser } from '../../lib/session.svelte';
  import { webTheme } from '../../lib/theme.svelte';

  interface Props {
    user: UserProfile | null;
    kontribusi?: PakarClinicalOverview['kontribusiSaya'] | null;
    loggingOut?: boolean;
    onOpenChangePassword: () => void;
    onLogout: () => void;
    onProfileUpdated?: (msg: string) => void;
  }

  let {
    user,
    kontribusi = null,
    loggingOut = false,
    onOpenChangePassword,
    onLogout,
    onProfileUpdated,
  }: Props = $props();

  let nama = $state(untrack(() => user?.nama ?? ''));
  let noHp = $state(untrack(() => user?.noHp ?? ''));
  let spesialisasi = $state(untrack(() => user?.spesialisasi ?? 'Dokter Umum'));
  let instansi = $state(untrack(() => user?.instansi ?? ''));
  let tahunLahir = $state(untrack(() => (user?.tahunLahir ? String(user.tahunLahir) : '')));

  let saving = $state(false);
  let feedback = $state<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  let lastSyncedUserId = untrack(() => user?.id ?? -1);

  $effect(() => {
    if (!user) return;
    if (user.id !== lastSyncedUserId) {
      lastSyncedUserId = user.id;
      nama = user.nama;
      noHp = user.noHp ?? '';
      spesialisasi = user.spesialisasi ?? 'Dokter Umum';
      instansi = user.instansi ?? '';
      tahunLahir = user.tahunLahir ? String(user.tahunLahir) : '';
    }
  });

  const initials = $derived(getInitials(user?.nama?.replace(/^dr\.\s*/i, '')));

  async function handleSave(e: SubmitEvent) {
    e.preventDefault();
    if (!user || saving) return;
    feedback = null;

    const cleanNama = nama.trim();
    if (cleanNama.length < 2) {
      feedback = { kind: 'bad', text: 'Nama lengkap minimal 2 karakter.' };
      return;
    }

    const parsedYear = tahunLahir.trim() ? Number(tahunLahir.trim()) : null;
    if (parsedYear !== null && (!Number.isInteger(parsedYear) || parsedYear < 1920 || parsedYear > new Date().getFullYear())) {
      feedback = { kind: 'bad', text: 'Tahun lahir tidak valid.' };
      return;
    }

    saving = true;
    try {
      const updated = await api.patch<UserProfile>('/api/users/me', {
        nama: cleanNama,
        noHp: noHp.trim() || null,
        spesialisasi: spesialisasi.trim() || null,
        instansi: instansi.trim() || null,
        tahunLahir: parsedYear,
      });
      setUser(updated);
      nama = updated.nama;
      noHp = updated.noHp ?? '';
      spesialisasi = updated.spesialisasi ?? 'Dokter Umum';
      instansi = updated.instansi ?? '';
      tahunLahir = updated.tahunLahir ? String(updated.tahunLahir) : '';
      const msg = 'Profil dokter berhasil diperbarui.';
      feedback = { kind: 'ok', text: msg };
      onProfileUpdated?.(msg);
    } catch (err) {
      feedback = { kind: 'bad', text: errorMessage(err) };
    } finally {
      saving = false;
    }
  }
</script>

<section class="profile-shell" aria-labelledby="profile-heading">
  <!-- Kartu Identitas Dokter -->
  <article class="glass-card identity-card">
    <div class="identity-left">
      <div class="big-avatar" aria-hidden="true">{initials}</div>
      <div class="id-copy">
        <div class="id-badges">
          <span class="soft-pill ok">STR Terverifikasi</span>
          <span class="soft-pill accent">Ahli Pakar</span>
        </div>
        <h2 id="profile-heading">{user?.nama ?? 'Dokter Pakar'}</h2>
        <p class="id-meta">
          {user?.spesialisasi ?? 'Dokter Umum'} · {user?.instansi ?? 'Layanan Kesehatan Screna'}
        </p>
        <p class="id-str">
          Nomor STR: <code>{user?.nomorStr ?? '-'}</code> · Diverifikasi oleh Admin Screna
        </p>
      </div>
    </div>

    <div class="contrib-grid">
      <div class="contrib-tile">
        <strong>{kontribusi?.jumlahVersiDisusun ?? 0}</strong>
        <span>Versi Disusun</span>
      </div>
      <div class="contrib-tile">
        <strong>{kontribusi?.jumlahValidasiSelesai ?? 0}</strong>
        <span>Validasi Silang</span>
      </div>
      <div class="contrib-tile">
        <strong>{kontribusi?.totalAktivitas ?? 0}</strong>
        <span>Total Aktivitas</span>
      </div>
    </div>
  </article>

  <div class="profile-grid">
    <!-- Formulir Data Pribadi & Praktik -->
    <article class="glass-card form-card">
      <div class="card-head">
        <h3>Data Pribadi &amp; Praktik</h3>
        <p>Perbarui informasi profil yang tampil pada riwayat penyusunan dan validasi skrining.</p>
      </div>

      {#if feedback}
        <div class="inline-msg" class:ok={feedback.kind === 'ok'} class:bad={feedback.kind === 'bad'} role="status">
          <span>{feedback.text}</span>
          <button type="button" aria-label="Tutup" onclick={() => (feedback = null)}>&times;</button>
        </div>
      {/if}

      <form class="profile-form" onsubmit={handleSave} novalidate>
        <label class="field">
          <span>Nama Lengkap &amp; Gelar</span>
          <input type="text" required bind:value={nama} disabled={saving} />
        </label>

        <div class="field-row">
          <label class="field">
            <span>Email Akun (tetap)</span>
            <input type="email" value={user?.email ?? ''} readonly class="readonly-field" />
          </label>
          <label class="field">
            <span>Nomor HP</span>
            <input type="tel" placeholder="Contoh: 081234567890" bind:value={noHp} disabled={saving} />
          </label>
        </div>

        <div class="field-row">
          <label class="field">
            <span>Spesialisasi</span>
            <input type="text" placeholder="Contoh: Spesialis Penyakit Dalam" bind:value={spesialisasi} disabled={saving} />
          </label>
          <label class="field">
            <span>Instansi / Fasilitas Kesehatan</span>
            <input type="text" placeholder="Contoh: RS Umum Daerah" bind:value={instansi} disabled={saving} />
          </label>
        </div>

        <div class="field-row">
          <label class="field">
            <span>Tahun Lahir</span>
            <input
              type="text"
              inputmode="numeric"
              maxlength="4"
              placeholder="Contoh: 1988"
              bind:value={tahunLahir}
              disabled={saving}
            />
          </label>
          <label class="field">
            <span>Nomor STR (diverifikasi Admin)</span>
            <input type="text" value={user?.nomorStr ?? '-'} readonly class="readonly-field mono" />
          </label>
        </div>

        <div class="form-foot">
          <span class="saved-hint">
            {#if kontribusi?.terakhirAktif}
              Aktivitas terakhir: {formatAuditWibTime(kontribusi.terakhirAktif)}
            {:else}
              Perubahan nama dan instansi langsung terlihat pada portal.
            {/if}
          </span>
          <button type="submit" class="btn-primary" disabled={saving}>
            {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>
      </form>
    </article>

    <!-- Keamanan & Preferensi Portal -->
    <div class="side-stack">
      <article class="glass-card settings-card">
        <div class="card-head">
          <h3>Tampilan &amp; Keamanan</h3>
          <p>Pengaturan tema portal dan keamanan akun dokter.</p>
        </div>

        <div class="setting-row">
          <div>
            <strong>Tema Tampilan</strong>
            <span>Sesuaikan nuansa terang atau gelap untuk kenyamanan membaca.</span>
          </div>
          <div class="theme-seg" role="group" aria-label="Pilih tema tampilan">
            <button
              type="button"
              class:active={!webTheme.isDark}
              onclick={() => {
                if (webTheme.isDark) webTheme.toggle();
              }}
            >
              Terang
            </button>
            <button
              type="button"
              class:active={webTheme.isDark}
              onclick={() => {
                if (!webTheme.isDark) webTheme.toggle();
              }}
            >
              Gelap
            </button>
          </div>
        </div>

        <div class="setting-row">
          <div>
            <strong>Kata Sandi Akun</strong>
            <span>Ganti kata sandi secara berkala untuk menjaga keamanan akses.</span>
          </div>
          <button type="button" class="btn-glass" onclick={onOpenChangePassword}>
            Ubah Sandi
          </button>
        </div>
      </article>

      <article class="glass-card role-card">
        <h3>Peran Ahli Pakar Screna</h3>
        <p>
          Portal ini dikhususkan untuk membantu mengelola pertanyaan skrining awal, logika penentuan penanganan,
          panduan edukasi non-obat, serta validasi silang antar dokter sebelum diterbitkan ke aplikasi pasien.
        </p>
        <p class="role-note">
          Screna tidak menyediakan layanan konsultasi pasien di portal web. Pasien diarahkan langsung menuju IGD,
          rumah sakit, atau klinik terdekat melalui aplikasi Android.
        </p>
        <button type="button" class="logout-pill" onclick={onLogout} disabled={loggingOut}>
          {loggingOut ? 'Keluar...' : 'Keluar dari Portal'}
        </button>
      </article>
    </div>
  </div>
</section>

<style>
  .profile-shell {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .glass-card {
    background: var(--screna-glass-card);
    backdrop-filter: saturate(1.8) blur(18px);
    -webkit-backdrop-filter: saturate(1.8) blur(18px);
    border: 1px solid var(--screna-glass-border);
    box-shadow: var(--screna-glass-specular), var(--screna-shadow-sm);
    border-radius: 22px;
    padding: 1.4rem 1.55rem;
  }

  .identity-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1.25rem 2rem;
    flex-wrap: wrap;
  }

  .identity-left {
    display: flex;
    align-items: center;
    gap: 1.1rem;
    min-width: 0;
  }

  .big-avatar {
    width: 68px;
    height: 68px;
    border-radius: 22px;
    background: var(--screna-primary-gradient);
    color: #ffffff;
    font-size: 1.5rem;
    font-weight: 800;
    display: grid;
    place-items: center;
    flex-shrink: 0;
    box-shadow: 0 10px 24px rgba(14, 165, 233, 0.28);
  }

  .id-copy {
    display: flex;
    flex-direction: column;
    gap: 0.22rem;
  }

  .id-badges {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }

  .soft-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.18rem 0.62rem;
    border-radius: 999px;
    font-size: 0.72rem;
    font-weight: 700;
  }

  .soft-pill.ok {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .soft-pill.accent {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .id-copy h2 {
    margin: 0;
    font-size: 1.38rem;
    font-weight: 800;
    letter-spacing: -0.025em;
  }

  .id-meta,
  .id-str {
    margin: 0;
    font-size: 0.84rem;
    color: var(--screna-text-secondary);
  }

  .id-str code {
    font-family: var(--font-mono);
    font-weight: 700;
    color: var(--screna-text);
  }

  .contrib-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(96px, 1fr));
    gap: 0.65rem;
  }

  .contrib-tile {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 16px;
    padding: 0.8rem 0.9rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }

  .contrib-tile strong {
    font-size: 1.4rem;
    font-weight: 800;
    color: var(--screna-text);
    line-height: 1.15;
  }

  .contrib-tile span {
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--screna-text-secondary);
  }

  .profile-grid {
    display: grid;
    grid-template-columns: 1.3fr 1fr;
    gap: 1.15rem;
    align-items: start;
  }

  .side-stack {
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .card-head {
    margin-bottom: 1rem;
  }

  .card-head h3,
  .role-card h3 {
    margin: 0 0 0.18rem;
    font-size: 1.02rem;
    font-weight: 800;
  }

  .card-head p {
    margin: 0;
    font-size: 0.81rem;
    color: var(--screna-text-secondary);
  }

  .inline-msg {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    padding: 0.75rem 0.95rem;
    border-radius: 14px;
    font-size: 0.84rem;
    font-weight: 600;
    margin-bottom: 0.95rem;
    border: 1px solid;
  }

  .inline-msg.ok {
    background: var(--t3-latar);
    border-color: var(--t3-garis);
    color: var(--t3-teks);
  }

  .inline-msg.bad {
    background: var(--t1-latar);
    border-color: var(--t1-garis);
    color: var(--t1-teks);
  }

  .inline-msg button {
    border: none;
    background: none;
    color: inherit;
    font-size: 1.2rem;
    cursor: pointer;
  }

  .profile-form {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .field-row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.85rem;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.34rem;
  }

  .field span {
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--screna-text-secondary);
  }

  .field input {
    width: 100%;
    min-height: 42px;
    padding: 0.52rem 0.9rem;
    border-radius: 13px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
    font: 500 0.87rem/1.3 var(--screna-font);
  }

  .field input:focus {
    outline: none;
    border-color: var(--screna-primary);
    box-shadow: var(--fokus);
  }

  .field input.readonly-field {
    background: var(--screna-surface-2);
    color: var(--screna-text-secondary);
    cursor: default;
  }

  .field input.mono {
    font-family: var(--font-mono);
    font-size: 0.83rem;
  }

  .form-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    padding-top: 0.4rem;
  }

  .saved-hint {
    font-size: 0.77rem;
    color: var(--screna-text-secondary);
  }

  .btn-primary,
  .btn-glass {
    min-height: 40px;
    padding: 0.5rem 1.15rem;
    border-radius: 999px;
    font: 700 0.83rem/1 var(--screna-font);
    cursor: pointer;
    white-space: nowrap;
  }

  .btn-primary {
    border: none;
    background: var(--screna-primary-gradient);
    color: #ffffff;
    box-shadow: 0 8px 18px rgba(14, 165, 233, 0.24);
  }

  .btn-glass {
    border: 1px solid var(--screna-glass-border);
    background: var(--screna-glass-strong);
    color: var(--screna-text);
  }

  .btn-primary:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .setting-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.9rem;
    padding: 0.85rem 0;
    border-top: 1px solid var(--garis-lembut);
  }

  .setting-row:first-of-type {
    padding-top: 0.4rem;
    border-top: none;
  }

  .setting-row strong {
    display: block;
    font-size: 0.86rem;
    color: var(--screna-text);
  }

  .setting-row span {
    font-size: 0.76rem;
    color: var(--screna-text-secondary);
  }

  .theme-seg {
    display: inline-flex;
    padding: 3px;
    border-radius: 999px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    flex-shrink: 0;
  }

  .theme-seg button {
    border: none;
    background: transparent;
    color: var(--screna-text-secondary);
    border-radius: 999px;
    padding: 0.34rem 0.78rem;
    font: 700 0.76rem/1 var(--screna-font);
    cursor: pointer;
  }

  .theme-seg button.active {
    background: var(--screna-surface);
    color: var(--screna-text);
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
  }

  .role-card {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }

  .role-card p {
    margin: 0;
    font-size: 0.82rem;
    color: var(--screna-text-secondary);
    line-height: 1.5;
  }

  .role-note {
    padding: 0.72rem 0.9rem;
    border-radius: 13px;
    background: var(--screna-surface-2);
    font-size: 0.79rem !important;
  }

  .logout-pill {
    margin-top: 0.25rem;
    align-self: flex-start;
    min-height: 38px;
    padding: 0.45rem 1.05rem;
    border-radius: 999px;
    border: 1px solid var(--t1-garis);
    background: var(--t1-latar);
    color: var(--t1-teks);
    font: 700 0.82rem/1 var(--screna-font);
    cursor: pointer;
  }

  .logout-pill:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  @media (max-width: 960px) {
    .profile-grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    .field-row {
      grid-template-columns: 1fr;
    }
    .contrib-grid {
      width: 100%;
    }
  }
</style>
