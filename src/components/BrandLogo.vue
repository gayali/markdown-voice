<script setup lang="ts">
import { useId } from 'vue'

const id = useId()
const tileGradId = `mv-tile-${id}`
const glowGradId = `mv-glow-${id}`
const mGradId = `mv-m-${id}`
</script>

<template>
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <defs>
      <linearGradient :id="tileGradId" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#252840" />
        <stop offset="100%" stop-color="#121319" />
      </linearGradient>
      <radialGradient :id="glowGradId" cx="50%" cy="45%" r="55%">
        <stop offset="0%" stop-color="#5E6AD2" stop-opacity="0.38" />
        <stop offset="100%" stop-color="#121319" stop-opacity="0" />
      </radialGradient>
      <linearGradient :id="mGradId" x1="12" y1="18" x2="36" y2="46" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#FDFAFF" />
        <stop offset="100%" stop-color="#BDC2FF" />
      </linearGradient>
    </defs>
    <rect x="1" y="1" width="62" height="62" rx="15" :fill="`url(#${tileGradId})`" />
    <rect x="1" y="1" width="62" height="62" rx="15" :fill="`url(#${glowGradId})`" />
    <rect
      x="1.5"
      y="1.5"
      width="61"
      height="61"
      rx="14.5"
      stroke="#5E6AD2"
      stroke-opacity="0.55"
      stroke-width="1.5"
    />
    <path
      d="M12.5 43.5V20.5L24.25 34.5L36 20.5V43.5"
      :stroke="`url(#${mGradId})`"
      stroke-width="5.6"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <line
      x1="44.5"
      y1="22.5"
      x2="44.5"
      y2="41.5"
      stroke="#7E88EA"
      stroke-width="5.2"
      stroke-linecap="round"
    />
    <line
      x1="52.5"
      y1="28"
      x2="52.5"
      y2="36"
      stroke="#FFB867"
      stroke-width="5.2"
      stroke-linecap="round"
    />
  </svg>
</template>
