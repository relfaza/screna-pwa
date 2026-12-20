<script lang="ts">
  import { formatNumberId, formatWibTimestamp, type AdminOperationalOverview } from '../../lib/adminOverview';

  interface Props {
    overview: AdminOperationalOverview | null;
    loading: boolean;
    error: string | null;
    onRetry: () => void;
  }

  let { overview, loading, error, onRetry }: Props = $props();

  const updatedLabel = $derived(
    overview ? `Diperbarui: ${formatWibTimestamp(overview.updatedAt)}` : 'Memuat pembaruan...'
  );

  const trendText = $derived.by(() => {
    if (!overview) return '';
    const v = overview.screenings.trendPercent;
    const prefix = v >= 0 ? '+' : '';
    return `${prefix}${v}% dibanding kemarin`;
  });

  const hasTriageData = $derived.by(() => {
    if (!overview) return false;
    return overview.triage.T1.count + overview.triage.T2.count + overview.triage.T3.count > 0;
  });
</script>

<section class="summary-section" aria-labelledby="summary-heading">
  <div class="section-header">
    <h2 id="summary-heading">Ringkasan Operasional (Anonim)</h2>
    <span class="updated-stamp">{updatedLabel}</span>
  </div>

  {#if error}
    <div class="error-box" role="alert">
      <span>{error}</span>
      <button type="button" class="retry-btn" onclick={onRetry}>Muat ulang</button>
    </div>
  {:else if loading && !overview}
    <div class="stats-grid" aria-busy="true" aria-label="Memuat ringkasan operasional">
      {#each [1, 2, 3, 4] as item (item)}
        <div class="stat-card skeleton">
          <div class="sk-line short"></div>
          <div class="sk-line big"></div>
          <div class="sk-line med"></div>
        </div>
      {/each}
    </div>
  {:else if overview}
    <div class="stats-grid">
      <!-- 1. Total Pengguna -->
      <article class="stat-card">
        <div class="card-top">
          <span class="card-label">Total Pengguna</span>
          <div class="card-icon teal" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <circle cx="9.5" cy="8.25" r="3.25" stroke="currentColor" stroke-width="1.8" />
              <path
                d="M3.75 18.75C3.75 15.85 6.32 13.75 9.5 13.75C12.68 13.75 15.25 15.85 15.25 18.75"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
              />
              <circle cx="16.75" cy="9.25" r="2.25" stroke="currentColor" stroke-width="1.7" />
              <path
                d="M16.75 14C18.85 14 20.25 15.35 20.25 17.5"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
              />
            </svg>
          </div>
        </div>
        <div class="metric-value">{formatNumberId(overview.users.total)}</div>
        <p class="metric-sub">
          {formatNumberId(overview.users.pakar)} Pakar &bull; {formatNumberId(overview.users.admin)} Admin &bull; {formatNumberId(overview.users.anonim)} Anonim
        </p>
      </article>

      <!-- 2. Skrining Hari Ini -->
      <article class="stat-card">
        <div class="card-top">
          <span class="card-label">Skrining Hari Ini</span>
          <div class="card-icon teal" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="M4 12.5H7.5L10 6.5L13.5 17.5L16 12.5H20"
                stroke="currentColor"
                stroke-width="1.9"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </div>
        </div>
        <div class="metric-value">{formatNumberId(overview.screenings.today)}</div>
        <p class="metric-trend" class:down={overview.screenings.trendPercent < 0}>
          <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
            {#if overview.screenings.trendPercent < 0}
              <path d="M3.5 5.5L8 10L12.5 5.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
            {:else}
              <path d="M3.5 10.5L8 6L12.5 10.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
            {/if}
          </svg>
          <span>{trendText}</span>
        </p>
      </article>

      <!-- 3. Proporsi Red Flag -->
      <article class="stat-card">
        <div class="card-top">
          <span class="card-label">Proporsi Red Flag</span>
          <div class="card-icon danger" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="M12 4.25L20.5 19H3.5L12 4.25Z"
                stroke="currentColor"
                stroke-width="1.85"
                stroke-linejoin="round"
              />
              <path d="M12 9.5V13.5" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" />
              <circle cx="12" cy="16.25" r="0.95" fill="currentColor" />
            </svg>
          </div>
        </div>
        <div class="metric-value">{overview.redFlag.percentage.toLocaleString('id-ID')}%</div>
        <p class="metric-danger">
          {formatNumberId(overview.redFlag.todayCases)} kasus tanda waspada hari ini
        </p>
      </article>

      <!-- 4. Distribusi T1 / T2 / T3 -->
      <article class="stat-card">
        <div class="card-top">
          <span class="card-label">Distribusi T1 / T2 / T3</span>
          <div class="card-icon neutral" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <rect x="4" y="6" width="16" height="3" rx="1.5" fill="#C62828" />
              <rect x="4" y="10.75" width="12" height="3" rx="1.5" fill="#E08E0B" />
              <rect x="4" y="15.5" width="14" height="3" rx="1.5" fill="#2E7D32" />
            </svg>
          </div>
        </div>

        <div class="triage-body">
          <div
            class="triage-bar"
            role="img"
            aria-label={`Distribusi triase: T1 ${overview.triage.T1.percentage} persen, T2 ${overview.triage.T2.percentage} persen, T3 ${overview.triage.T3.percentage} persen`}
          >
            {#if hasTriageData}
              {#if overview.triage.T1.percentage > 0}
                <span class="seg t1" style={`width: ${overview.triage.T1.percentage}%`}></span>
              {/if}
              {#if overview.triage.T2.percentage > 0}
                <span class="seg t2" style={`width: ${overview.triage.T2.percentage}%`}></span>
              {/if}
              {#if overview.triage.T3.percentage > 0}
                <span class="seg t3" style={`width: ${overview.triage.T3.percentage}%`}></span>
              {/if}
            {:else}
              <span class="seg empty" style="width: 100%"></span>
            {/if}
          </div>

          <div class="triage-legend">
            <span class="legend-item">
              <i class="dot t1" aria-hidden="true"></i>
              <strong>T1</strong> {overview.triage.T1.percentage}%
            </span>
            <span class="legend-item">
              <i class="dot t2" aria-hidden="true"></i>
              <strong>T2</strong> {overview.triage.T2.percentage}%
            </span>
            <span class="legend-item">
              <i class="dot t3" aria-hidden="true"></i>
              <strong>T3</strong> {overview.triage.T3.percentage}%
            </span>
          </div>
        </div>
      </article>
    </div>
  {/if}
</section>

<style>
  .summary-section {
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .section-header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.75rem 1rem;
    flex-wrap: wrap;
  }

  .section-header h2 {
    margin: 0;
    font-size: 1.08rem;
    font-weight: 700;
    color: #1f2933;
    letter-spacing: -0.01em;
    font-family: var(--screna-font, 'Inter', 'Poppins', sans-serif);
  }

  .updated-stamp {
    font-size: 0.82rem;
    font-weight: 500;
    color: #616e7c;
  }

  .error-box {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.95rem 1.15rem;
    border-radius: 12px;
    background: #fdecea;
    border: 1px solid #f5c6cb;
    color: #c62828;
    font-size: 0.9rem;
    font-weight: 600;
  }

  .retry-btn {
    border: 1px solid #c62828;
    background: #ffffff;
    color: #c62828;
    border-radius: 8px;
    padding: 0.45rem 0.85rem;
    font: 600 0.82rem var(--screna-font, 'Inter', 'Poppins', sans-serif);
    cursor: pointer;
    flex-shrink: 0;
  }

  .retry-btn:hover {
    background: #fdecea;
  }

  .stats-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 1.15rem;
  }

  .stat-card {
    background: #ffffff;
    border: 1px solid #e4e9ef;
    border-radius: 14px;
    padding: 1.25rem 1.3rem;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 0.75rem;
    min-height: 152px;
    box-shadow: 0 1px 3px rgba(31, 41, 51, 0.03);
  }

  .card-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .card-label {
    font-size: 0.86rem;
    font-weight: 600;
    color: #616e7c;
    line-height: 1.35;
  }

  .card-icon {
    width: 38px;
    height: 38px;
    border-radius: 10px;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .card-icon svg {
    width: 20px;
    height: 20px;
  }

  .card-icon.teal {
    background: #e6f4f3;
    color: #0e7c7b;
  }

  .card-icon.danger {
    background: #fdecea;
    color: #c62828;
  }

  .card-icon.neutral {
    background: #f5f7fa;
  }

  .metric-value {
    font-size: 2rem;
    font-weight: 800;
    line-height: 1.1;
    color: #1f2933;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
  }

  .metric-sub {
    margin: 0;
    font-size: 0.81rem;
    color: #616e7c;
    line-height: 1.4;
    max-width: none;
  }

  .metric-trend {
    margin: 0;
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    font-size: 0.81rem;
    font-weight: 600;
    color: #2e7d32;
    line-height: 1.35;
  }

  .metric-trend.down {
    color: #c62828;
  }

  .metric-trend svg {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
  }

  .metric-danger {
    margin: 0;
    font-size: 0.81rem;
    font-weight: 600;
    color: #c62828;
    line-height: 1.4;
  }

  .triage-body {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    margin-top: auto;
  }

  .triage-bar {
    display: flex;
    width: 100%;
    height: 12px;
    border-radius: 999px;
    overflow: hidden;
    background: #eef2f6;
    gap: 2px;
  }

  .seg {
    display: block;
    height: 100%;
    transition: width 0.3s ease;
  }

  .seg.t1 {
    background: #c62828;
  }

  .seg.t2 {
    background: #e08e0b;
  }

  .seg.t3 {
    background: #2e7d32;
  }

  .seg.empty {
    background: #dce3ea;
  }

  .triage-legend {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.45rem;
    flex-wrap: wrap;
    font-size: 0.81rem;
    color: #52606d;
    font-variant-numeric: tabular-nums;
  }

  .legend-item {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }

  .legend-item strong {
    color: #1f2933;
    font-weight: 700;
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    display: inline-block;
  }

  .dot.t1 {
    background: #c62828;
  }

  .dot.t2 {
    background: #e08e0b;
  }

  .dot.t3 {
    background: #2e7d32;
  }

  /* Skeleton loading */
  .skeleton {
    pointer-events: none;
  }

  .sk-line {
    border-radius: 8px;
    background: linear-gradient(90deg, #edf1f5 25%, #f6f8fa 50%, #edf1f5 75%);
    background-size: 200% 100%;
    animation: sk-shimmer 1.3s ease infinite;
  }

  .sk-line.short {
    width: 48%;
    height: 14px;
  }

  .sk-line.big {
    width: 36%;
    height: 34px;
  }

  .sk-line.med {
    width: 78%;
    height: 14px;
  }

  @keyframes sk-shimmer {
    from {
      background-position: 200% 0;
    }
    to {
      background-position: -200% 0;
    }
  }

  @media (max-width: 1200px) {
    .stats-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .stats-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
