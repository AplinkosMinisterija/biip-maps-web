<template>
  <details
    :open="!phone"
    :class="[
      FLOAT_CARD,
      'max-h-[45vh] w-max max-w-[min(31rem,calc(100vw-100px))] overflow-auto px-3 text-xs text-ink',
    ]"
  >
    <summary
      :class="[FOCUS_RING, 'cursor-pointer font-semibold', phone ? 'min-h-11 py-3' : 'py-2']"
    >
      Legenda
    </summary>
    <div class="flex flex-wrap gap-x-6 gap-y-2 pb-3">
      <section>
        <h2 class="mb-1 font-semibold">Maršrutų būsenos</h2>
        <ul class="space-y-1">
          <li v-for="(style, status) in STATUS_STYLE" :key="status" class="flex items-center gap-2">
            <svg width="26" height="10" aria-hidden="true">
              <path
                d="M1 5h24"
                :stroke="style.color"
                stroke-width="4"
                :stroke-dasharray="style.dash?.join(' ')"
              />
            </svg>
            {{ STATUSES[status] }}
          </li>
          <li v-if="showAll" class="flex items-center gap-2">
            <span class="h-0.5 w-[26px] bg-[#4d596b]/40" aria-hidden="true" />
            Visi maršrutai
          </li>
        </ul>
      </section>
      <section v-if="species.length">
        <h2 class="mb-1 font-semibold">Pėdsakai žemėlapyje</h2>
        <ul class="space-y-1">
          <li v-for="[id, name] in species" :key="id" class="flex items-center gap-2">
            <span
              class="ml-2 h-3 w-3 rounded-full"
              :style="{ backgroundColor: colors.get(id) }"
              aria-hidden="true"
            />
            {{ name }}
          </li>
          <li class="flex items-center gap-2">
            <span
              class="ml-0.5 grid h-5 w-5 place-items-center rounded-full bg-[#344956] text-white"
              aria-hidden="true"
            >
              3
            </span>
            Įrašų grupė
          </li>
          <li class="flex items-center gap-2">
            <span class="ml-2 w-3 text-center" aria-hidden="true">▲</span>
            Judėjimo kryptis priartinus
          </li>
        </ul>
      </section>
    </div>
  </details>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { FLOAT_CARD, FOCUS_RING } from '@/components/hunting/hub/shell/controls';
import { STATUSES, STATUS_STYLE, type Footprint } from '@/utils/hunting/hub/pedsakai/model';

const props = defineProps<{
  records: Footprint[];
  colors: Map<number, string>;
  phone: boolean;
  showAll: boolean;
}>();
const species = computed(() =>
  [...new Map(props.records.map((record) => [record.animalId, record.animalName]))].sort((a, b) =>
    a[1].localeCompare(b[1], 'lt'),
  ),
);
</script>
