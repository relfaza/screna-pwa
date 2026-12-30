<script lang="ts">
  interface Props {
    size?: number;
    variant?: 'squircle' | 'circle';
    class?: string;
  }

  let { size = 36, variant = 'squircle', class: className = '' }: Props = $props();
</script>

<span
  class="brand-logo {variant} {className}"
  style:width="{size}px"
  style:height="{size}px"
  aria-hidden="true"
>
  <img src="/screna-logo.png" alt="" draggable="false" />
</span>

<style>
  .brand-logo {
    display: inline-grid;
    place-items: center;
    flex-shrink: 0;
    background: #ffffff;
    border: 1px solid var(--screna-border, #c7d1de);
    padding: 12%;
    box-sizing: border-box;
    overflow: hidden;
  }

  .brand-logo.squircle {
    border-radius: 28%;
  }

  .brand-logo.circle {
    border-radius: 50%;
  }

  .brand-logo img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
    user-select: none;
  }
</style>
