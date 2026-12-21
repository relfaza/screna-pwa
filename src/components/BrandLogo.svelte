<script module lang="ts">
  let nextLogoId = 0;
</script>

<script lang="ts">
  interface Props {
    size?: number;
    class?: string;
  }

  let { size = 36, class: className = '' }: Props = $props();
  const gradId = `screna-logo-grad-${++nextLogoId}`;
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
  <defs>
    <linearGradient id={gradId} x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#0D7591" />
      <stop offset="55%" stop-color="#0A84A3" />
      <stop offset="100%" stop-color="#0890B1" />
    </linearGradient>
  </defs>
  <rect width="48" height="48" rx="13" fill="url(#{gradId})" />
  <rect
    x="12.5"
    y="18.25"
    width="23"
    height="16.5"
    rx="3"
    stroke="#FFFFFF"
    stroke-width="2.85"
    stroke-linejoin="round"
  />
  <path
    d="M19.25 18.25V15.5C19.25 14.4 20.15 13.5 21.25 13.5H26.75C27.85 13.5 28.75 14.4 28.75 15.5V18.25"
    stroke="#FFFFFF"
    stroke-width="2.85"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
  <path
    d="M24 22.6V30.4M20.1 26.5H27.9"
    stroke="#FFFFFF"
    stroke-width="2.85"
    stroke-linecap="round"
  />
</svg>

<style>
  .brand-logo {
    display: block;
    flex-shrink: 0;
  }
</style>
