<template>
  <div class="flex flex-col gap-4 text-sm text-ink">
    <fieldset class="min-w-0">
      <legend class="mb-1 font-semibold">Laikotarpis</legend>
      <div class="grid grid-cols-2 gap-2">
        <label class="min-w-0">
          <span class="text-ink-muted">Nuo</span>
          <input
            type="date"
            :class="field"
            :min="interval.from"
            :max="filters.to"
            :value="filters.from === interval.from ? '' : filters.from"
            @change="setDay('nuo', $event)"
          />
        </label>
        <label class="min-w-0">
          <span class="text-ink-muted">Iki</span>
          <input
            type="date"
            :class="field"
            :min="filters.from"
            :max="interval.to"
            :value="filters.to === interval.to ? '' : filters.to"
            @change="setDay('iki', $event)"
          />
        </label>
      </div>
      <p class="mt-1 text-[13px] text-ink-muted">{{ interval.from }} – {{ interval.to }}</p>
    </fieldset>
    <div class="grid gap-1">
      <label for="pedsakai-status" class="font-semibold">Būsena</label>
      <select
        id="pedsakai-status"
        :class="field"
        :value="filters.status ?? ''"
        @change="update('busena', $event)"
      >
        <option value="">Visos būsenos</option>
        <option v-for="(label, status) in STATUSES" :key="status" :value="status">
          {{ label }}
        </option>
      </select>
    </div>
    <div class="grid gap-1">
      <label for="pedsakai-species" class="font-semibold">{{ S.species }}</label>
      <select
        id="pedsakai-species"
        :class="field"
        :value="filters.animal ?? ''"
        @change="update('pedsaku-rusis', $event)"
      >
        <option value="">Visos rūšys</option>
        <option v-if="missingAnimal" :value="filters.animal">Rūšies nėra</option>
        <option v-for="item in species" :key="item.id" :value="item.id">{{ item.name }}</option>
      </select>
    </div>
    <div class="grid gap-1">
      <label for="pedsakai-place" class="font-semibold">Savivaldybė</label>
      <select
        id="pedsakai-place"
        :class="field"
        :value="filters.municipality ?? ''"
        @change="update('sav', $event)"
      >
        <option value="">Visos savivaldybės</option>
        <option v-if="missingPlace" :value="filters.municipality">Savivaldybės nėra</option>
        <option v-for="item in places" :key="item.id" :value="item.id">{{ item.name }}</option>
      </select>
    </div>
    <form class="grid gap-1" @submit.prevent="emit('change', 'marsrutas', search)">
      <label for="pedsakai-search" class="font-semibold">Ieškoti pagal MPV arba maršruto Nr.</label>
      <div class="flex gap-2">
        <input
          id="pedsakai-search"
          v-model="search"
          type="search"
          :class="[field, 'min-w-0']"
          maxlength="80"
        />
        <button type="submit" :class="[BTN_SECONDARY, phone ? FIELD_TOUCH : '']">Ieškoti</button>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { Interval } from '@/utils/hunting/types';
import { STATUSES, type Filters } from '@/utils/hunting/hub/pedsakai/model';
import { S } from '@/utils/hunting/hub/strings';
import { BTN_SECONDARY, FIELD, FIELD_TOUCH } from '@/components/hunting/hub/shell/controls';

type FilterKey = 'nuo' | 'iki' | 'busena' | 'pedsaku-rusis' | 'sav' | 'marsrutas';
interface Option {
  id: number;
  name: string;
}

const props = defineProps<{
  filters: Filters;
  interval: Interval;
  species: Option[];
  places: Option[];
  phone: boolean;
}>();
const emit = defineEmits(['change']);
const search = ref(props.filters.search);
watch(
  () => props.filters.search,
  (value) => (search.value = value),
);
const field = computed(() => [FIELD, props.phone ? FIELD_TOUCH : '']);
const missingAnimal = computed(
  () =>
    props.filters.animal !== null &&
    !props.species.some((item) => item.id === props.filters.animal),
);
const missingPlace = computed(
  () =>
    props.filters.municipality !== null &&
    !props.places.some((item) => item.id === props.filters.municipality),
);

function setDay(key: 'nuo' | 'iki', event: Event) {
  const input = event.target as HTMLInputElement;
  if (input.validity.valid) emit('change', key, input.value);
  else input.reportValidity();
}

function update(key: FilterKey, event: Event) {
  emit('change', key, (event.target as HTMLSelectElement).value);
}
</script>
