<script lang="ts">
  interface Props {
    size?: number;
    class?: string;
  }

  let { size = 36, class: className = '' }: Props = $props();
</script>

<svg
  class="brand-logo {className}"
  width={size}
  height={size}
  viewBox="0 0 48 48"
  fill="none"
  xmlns="http://www.w3.org/2000/svg"
  aria-hidden="true"
>
  <rect width="48" height="48" rx="13" fill="var(--screna-primary, #1677C2)" />
  <rect
    x="12.5"
    y="18.25"
    width="23"
    height="16.5"
    rx="3.2"
    stroke="#FFFFFF"
    stroke-width="2.8"
    stroke-linejoin="round"
  />
  <path
    d="M19.25 18.25V15.5C19.25 14.4 20.15 13.5 21.25 13.5H26.75C27.85 13.5 28.75 14.4 28.75 15.5V18.25"
    stroke="#FFFFFF"
    stroke-width="2.8"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
  <path
    d="M24 22.6V30.4M20.1 26.5H27.9"
    stroke="#FFFFFF"
    stroke-width="2.8"
    stroke-linecap="round"
  />
</svg>

<style>
  .brand-logo {
    display: block;
    flex-shrink: 0;
  }
</style>
