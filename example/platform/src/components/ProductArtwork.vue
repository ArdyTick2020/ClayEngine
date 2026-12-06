<script setup>
import { computed } from 'vue';

const props = defineProps({
  motif: { type: String, default: 'monitor' },
  theme: { type: Array, default: () => ['#1e293b', '#ff9900'] },
  label: { type: String, default: '' },
  compact: { type: Boolean, default: false },
});

const gradId = computed(() => `cmg-${props.motif}-${Math.abs(hashStr(props.theme.join('') + props.label))}`);
const bgStart = computed(() => props.theme?.[0] || '#1e293b');
const accent = computed(() => props.theme?.[1] || '#ff9900');
const isLight = computed(() => bgStart.value.toLowerCase().startsWith('#e') || bgStart.value.toLowerCase().startsWith('#f'));
const fg = computed(() => (isLight.value ? '#0f172a' : '#ffffff'));

function hashStr(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return h;
}
</script>

<template>
  <svg
    viewBox="0 0 320 240"
    :style="{ width: '100%', height: '100%', display: 'block' }"
    role="img"
    :aria-label="label || motif"
  >
    <defs>
      <linearGradient :id="gradId" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" :stop-color="bgStart" />
        <stop offset="100%" :stop-color="isLight ? '#cffafe' : '#0f172a'" />
      </linearGradient>
    </defs>

    <rect width="320" height="240" :fill="`url(#${gradId})`" />
    <!-- Subtle studio glow -->
    <circle cx="255" cy="48" r="88" :fill="accent" opacity="0.16" />
    <circle cx="52" cy="212" r="76" :fill="accent" opacity="0.10" />
    <ellipse cx="160" cy="196" rx="74" ry="12" fill="#000000" :opacity="isLight ? 0.1 : 0.34" />

    <!-- Headphones -->
    <g v-if="motif === 'headphones'">
      <path d="M98 130 A62 62 0 0 1 222 130" fill="none" :stroke="fg" stroke-width="14" stroke-linecap="round" />
      <path d="M104 130 A56 56 0 0 1 216 130" fill="none" :stroke="accent" stroke-width="4" stroke-linecap="round" opacity="0.9" />
      <rect x="82" y="122" width="32" height="58" rx="16" :fill="fg" />
      <rect x="92" y="130" width="12" height="42" rx="6" :fill="accent" />
      <rect x="206" y="122" width="32" height="58" rx="16" :fill="fg" />
      <rect x="216" y="130" width="12" height="42" rx="6" :fill="accent" />
    </g>

    <!-- Mechanical Keyboard -->
    <g v-else-if="motif === 'keyboard'">
      <rect x="44" y="88" width="232" height="86" rx="12" :fill="fg" opacity="0.95" />
      <rect x="52" y="96" width="216" height="70" rx="8" fill="#1e293b" />
      <g v-for="r in 4" :key="r">
        <rect
          v-for="c in 10"
          :key="`${r}-${c}`"
          :x="58 + (c - 1) * 20"
          :y="102 + (r - 1) * 15"
          :width="r === 4 && c === 4 ? 76 : 16"
          height="11"
          rx="2.5"
          :fill="(r === 1 && c === 1) || (r === 3 && c === 10) ? accent : '#e2e8f0'"
          :opacity="r === 4 && c > 4 && c < 8 ? 0 : 0.95"
        />
      </g>
      <circle cx="256" cy="107" r="6" :fill="accent" />
    </g>

    <!-- Monitor / Gaming Monitor -->
    <g v-else-if="motif === 'monitor' || motif === 'gaming-monitor'">
      <rect x="54" y="46" width="212" height="122" rx="10" :fill="fg" opacity="0.96" />
      <rect x="62" y="54" width="196" height="106" rx="5" fill="#0b1220" />
      <path d="M62 132 L112 96 L154 122 L202 78 L258 118 L258 160 L62 160 Z" :fill="accent" opacity="0.35" />
      <polyline points="68,128 112,96 154,122 202,78 252,114" fill="none" :stroke="accent" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
      <rect x="148" y="168" width="24" height="20" :fill="fg" opacity="0.9" />
      <rect x="116" y="186" width="88" height="8" rx="4" :fill="accent" />
      <text v-if="motif === 'gaming-monitor'" x="76" y="76" :fill="accent" font-size="13" font-weight="800">240Hz</text>
      <text v-else x="76" y="76" :fill="accent" font-size="13" font-weight="800">4K UHD</text>
    </g>

    <!-- Coffee Machine -->
    <g v-else-if="motif === 'coffee'">
      <rect x="96" y="48" width="128" height="138" rx="12" :fill="fg" opacity="0.94" />
      <rect x="108" y="60" width="104" height="36" rx="6" fill="#27272a" />
      <circle cx="160" cy="78" r="11" :fill="accent" />
      <rect x="112" y="106" width="96" height="58" rx="6" fill="#1c1917" />
      <rect x="142" y="108" width="36" height="12" rx="3" :fill="accent" />
      <line x1="178" y1="114" x2="218" y2="114" :stroke="accent" stroke-width="5" stroke-linecap="round" />
      <rect x="140" y="136" width="40" height="24" rx="5" fill="#fef3c7" />
      <rect x="102" y="170" width="116" height="12" rx="4" :fill="accent" opacity="0.85" />
    </g>

    <!-- Laptop -->
    <g v-else-if="motif === 'laptop'">
      <rect x="74" y="56" width="172" height="108" rx="10" fill="#e2e8f0" />
      <rect x="82" y="64" width="156" height="92" rx="4" fill="#0f172a" />
      <rect x="96" y="78" width="52" height="8" rx="4" :fill="accent" />
      <rect x="96" y="94" width="120" height="6" rx="3" fill="#475569" />
      <rect x="96" y="108" width="94" height="6" rx="3" fill="#475569" />
      <rect x="96" y="124" width="44" height="18" rx="4" :fill="accent" opacity="0.7" />
      <rect x="148" y="124" width="76" height="18" rx="4" fill="#334155" />
      <path d="M52 164 L268 164 L256 178 L64 178 Z" fill="#cbd5e1" />
      <rect x="138" y="164" width="44" height="4" rx="2" fill="#64748b" />
    </g>

    <!-- GaN Charger -->
    <g v-else-if="motif === 'charger'">
      <rect x="108" y="58" width="104" height="120" rx="16" :fill="fg" opacity="0.96" />
      <rect x="120" y="72" width="80" height="92" rx="10" fill="#1f2937" />
      <rect x="134" y="88" width="22" height="8" rx="4" :fill="accent" />
      <rect x="134" y="104" width="22" height="8" rx="4" :fill="accent" />
      <rect x="134" y="120" width="22" height="8" rx="4" :fill="accent" />
      <rect x="132" y="138" width="28" height="10" rx="2" fill="#9ca3af" />
      <text x="166" y="114" :fill="accent" font-size="14" font-weight="800">140</text>
      <text x="172" y="128" fill="#e5e7eb" font-size="10" font-weight="700">GaN</text>
    </g>

    <!-- Desk Lamp -->
    <g v-else-if="motif === 'lamp'">
      <polygon points="84,96 236,96 270,186 50,186" :fill="accent" opacity="0.22" />
      <rect x="60" y="80" width="200" height="16" rx="8" :fill="fg" />
      <rect x="74" y="92" width="172" height="4" rx="2" :fill="accent" />
      <rect x="148" y="64" width="24" height="20" rx="4" fill="#52525b" />
      <circle cx="160" cy="166" r="18" fill="#27272a" :stroke="accent" stroke-width="3" />
    </g>

    <!-- Books -->
    <g v-else-if="motif === 'book' || motif === 'book-viz'">
      <rect x="98" y="44" width="124" height="150" rx="8" :fill="fg" opacity="0.95" />
      <rect x="98" y="44" width="20" height="150" rx="4" :fill="accent" />
      <rect x="130" y="68" width="76" height="10" rx="4" fill="#1e293b" />
      <rect x="130" y="86" width="54" height="7" rx="3" fill="#64748b" />
      <g v-if="motif === 'book-viz'">
        <rect x="132" y="148" width="14" height="24" rx="2" :fill="accent" />
        <rect x="152" y="132" width="14" height="40" rx="2" fill="#0ea5e9" />
        <rect x="172" y="118" width="14" height="54" rx="2" :fill="accent" opacity="0.8" />
        <rect x="192" y="138" width="14" height="34" rx="2" fill="#10b981" />
      </g>
      <g v-else>
        <circle cx="168" cy="142" r="24" fill="none" :stroke="accent" stroke-width="5" />
        <circle cx="168" cy="142" r="10" :fill="accent" />
      </g>
    </g>

    <!-- Backpack -->
    <g v-else-if="motif === 'backpack'">
      <path d="M138 56 A22 20 0 0 1 182 56" fill="none" :stroke="accent" stroke-width="8" stroke-linecap="round" />
      <rect x="98" y="58" width="124" height="134" rx="28" :fill="fg" opacity="0.92" />
      <rect x="114" y="116" width="92" height="60" rx="14" fill="#1c1917" />
      <line x1="118" y1="132" x2="202" y2="132" :stroke="accent" stroke-width="4" stroke-linecap="round" />
      <rect x="150" y="88" width="20" height="12" rx="3" :fill="accent" />
    </g>

    <!-- Smartwatch -->
    <g v-else-if="motif === 'watch'">
      <rect x="138" y="34" width="44" height="172" rx="14" fill="#334155" />
      <circle cx="160" cy="120" r="46" :fill="fg" />
      <circle cx="160" cy="120" r="38" fill="#0f172a" />
      <circle cx="160" cy="120" r="28" fill="none" :stroke="accent" stroke-width="6" stroke-dasharray="130 50" stroke-linecap="round" />
      <text x="160" y="125" text-anchor="middle" fill="#ffffff" font-size="14" font-weight="800">10:08</text>
    </g>

    <!-- Microphone -->
    <g v-else-if="motif === 'mic'">
      <rect x="130" y="46" width="60" height="92" rx="30" :fill="fg" />
      <rect x="140" y="64" width="40" height="5" rx="2" :fill="accent" />
      <rect x="140" y="78" width="40" height="5" rx="2" :fill="accent" />
      <rect x="140" y="92" width="40" height="5" rx="2" :fill="accent" />
      <path d="M112 114 A48 44 0 0 0 208 114" fill="none" :stroke="accent" stroke-width="6" stroke-linecap="round" />
      <rect x="156" y="158" width="8" height="24" :fill="fg" />
      <rect x="122" y="180" width="76" height="10" rx="5" :fill="fg" />
    </g>

    <!-- Dock -->
    <g v-else-if="motif === 'dock'">
      <rect x="52" y="96" width="216" height="54" rx="10" fill="#cbd5e1" />
      <rect x="62" y="106" width="196" height="34" rx="6" fill="#0f172a" />
      <rect x="76" y="119" width="18" height="8" rx="4" :fill="accent" />
      <rect x="104" y="119" width="18" height="8" rx="4" :fill="accent" />
      <rect x="132" y="117" width="32" height="12" rx="2" fill="#64748b" />
      <rect x="174" y="117" width="32" height="12" rx="2" fill="#64748b" />
      <circle cx="226" cy="123" r="6" fill="#38bdf8" />
      <circle cx="244" cy="123" r="4" fill="#22c55e" />
    </g>

    <!-- Gamepad -->
    <g v-else-if="motif === 'gamepad'">
      <path d="M92 92 C70 92 56 128 62 162 C66 178 86 180 100 162 L116 144 L204 144 L220 162 C234 180 254 178 258 162 C264 128 250 92 228 92 Z" :fill="fg" />
      <circle cx="116" cy="122" r="14" fill="#1e293b" />
      <circle cx="116" cy="122" r="7" :fill="accent" />
      <circle cx="192" cy="130" r="12" fill="#1e293b" />
      <circle cx="212" cy="110" r="5.5" :fill="accent" />
      <circle cx="224" cy="120" r="5.5" fill="#38bdf8" />
      <circle cx="212" cy="130" r="5.5" fill="#22c55e" />
      <circle cx="200" cy="120" r="5.5" fill="#f59e0b" />
    </g>

    <!-- Air Purifier -->
    <g v-else-if="motif === 'purifier'">
      <rect x="106" y="42" width="108" height="148" rx="18" fill="#ffffff" stroke="#0e7490" stroke-width="3" />
      <circle cx="160" cy="82" r="18" fill="#0f172a" />
      <text x="160" y="87" text-anchor="middle" fill="#22d3ee" font-size="12" font-weight="800">012</text>
      <g v-for="r in 4" :key="r">
        <line x1="126" :y1="122 + r * 12" x2="194" :y2="122 + r * 12" stroke="#0e7490" stroke-width="4" stroke-linecap="round" opacity="0.65" />
      </g>
    </g>

    <!-- Running Shoe -->
    <g v-else-if="motif === 'shoe'">
      <path d="M64 148 Q94 94 140 102 L174 88 Q210 120 256 130 Q268 136 264 152 L64 152 Z" :fill="fg" />
      <path d="M58 152 L268 152 Q266 172 238 172 L78 172 Q56 170 58 152 Z" :fill="accent" />
      <path d="M116 122 L176 134" :stroke="accent" stroke-width="6" stroke-linecap="round" />
    </g>

    <!-- Camp Chair -->
    <g v-else>
      <path d="M84 72 Q160 156 236 72 L222 132 Q160 166 98 132 Z" :fill="accent" />
      <line x1="112" y1="138" x2="92" y2="188" :stroke="fg" stroke-width="6" stroke-linecap="round" />
      <line x1="208" y1="138" x2="228" y2="188" :stroke="fg" stroke-width="6" stroke-linecap="round" />
      <line x1="112" y1="138" x2="210" y2="188" :stroke="fg" stroke-width="4" stroke-linecap="round" opacity="0.7" />
      <line x1="208" y1="138" x2="110" y2="188" :stroke="fg" stroke-width="4" stroke-linecap="round" opacity="0.7" />
    </g>

    <text
      v-if="!compact && label"
      x="160"
      y="222"
      text-anchor="middle"
      :fill="fg"
      opacity="0.78"
      font-size="11"
      font-weight="600"
      letter-spacing="0.4"
    >
      {{ label }}
    </text>
  </svg>
</template>
