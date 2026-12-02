<template>
  <section
    role="region"
    aria-labelledby="pedsakai-detail-title"
    class="flex min-h-0 flex-col text-sm text-ink"
    @keydown.esc.stop="emit('close')"
  >
    <header class="flex shrink-0 items-center justify-between gap-2 border-b border-line px-4 py-1">
      <h2
        id="pedsakai-detail-title"
        ref="heading"
        tabindex="-1"
        class="text-base font-bold focus:outline-none"
      >
        {{ record ? record.animalName : routeLabel(track) }}
      </h2>
      <button
        type="button"
        :aria-label="S.close"
        :class="[ICON_BTN, phone ? ICON_BTN_TOUCH : '', 'shrink-0']"
        @click="emit('close')"
      >
        ✕
      </button>
    </header>
    <div class="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-4">
      <dl v-if="record && survey" class="space-y-2">
        <div v-for="item in pointDetails" :key="item.label" class="flex justify-between gap-3">
          <dt class="text-ink-muted">{{ item.label }}</dt>
          <dd class="text-right font-semibold">{{ item.value }}</dd>
        </div>
      </dl>
      <template v-else-if="track">
        <dl class="space-y-1">
          <div class="flex justify-between gap-3">
            <dt class="text-ink-muted">MPV</dt>
            <dd class="text-right font-semibold">
              {{ areaLabel(first?.huntingArea ?? null) ?? '–' }}
            </dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="text-ink-muted">Savivaldybė</dt>
            <dd class="text-right font-semibold">
              {{ municipalityLabel(first?.municipality ?? null) ?? '–' }}
            </dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="text-ink-muted">Ilgis</dt>
            <dd class="text-right font-semibold">{{ formatValue(track.length, 'km') }}</dd>
          </div>
        </dl>
        <h3 class="font-bold">Maršruto apskaitos</h3>
        <ol class="space-y-2">
          <li v-for="row in surveys" :key="row.id" :class="[CARD, 'space-y-2 p-3']">
            <div class="flex flex-wrap items-center justify-between gap-1">
              <p class="font-bold">
                {{ row.date ?? 'Data nenurodyta' }}
                <span v-if="surveyTimes(row)" class="ml-1 font-normal text-ink-muted">{{
                  surveyTimes(row)
                }}</span>
              </p>
              <span :class="BADGE" :style="{ color: STATUS_STYLE[row.status].color }">{{
                STATUSES[row.status]
              }}</span>
            </div>
            <dl class="space-y-1">
              <div
                v-for="item in weather(row)"
                :key="item.label"
                class="flex justify-between gap-3"
              >
                <dt class="text-ink-muted">{{ item.label }}</dt>
                <dd>{{ item.value }}</dd>
              </div>
            </dl>
            <ul
              v-if="row.speciesTotals.length"
              aria-label="Pėdsakai pagal rūšis"
              class="space-y-1 border-t border-line pt-2"
            >
              <li
                v-for="item in row.speciesTotals"
                :key="item.animalId"
                class="flex justify-between gap-3"
              >
                <span>{{ item.animalName }}</span>
                <strong>{{ formatValue(item.count) }}</strong>
              </li>
            </ul>
          </li>
        </ol>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import {
  areaLabel,
  municipalityLabel,
  DIRECTIONS,
  formatValue,
  routeLabel,
  STATUSES,
  STATUS_STYLE,
  surveyTimes,
  type Footprint,
  type Survey,
} from '@/utils/hunting/hub/pedsakai/model';
import { S } from '@/utils/hunting/hub/strings';
import { BADGE, CARD, ICON_BTN, ICON_BTN_TOUCH } from '@/components/hunting/hub/shell/controls';
import { embedFocusAllowed } from '@/utils/hunting/hub/embed';

const props = defineProps<{
  record: Footprint | null;
  survey: Survey | null;
  surveys: Survey[];
  phone: boolean;
  embed: boolean;
}>();
const emit = defineEmits(['close']);
const heading = ref<HTMLElement | null>(null);
const first = computed(() => props.surveys[0]);
const track = computed(() => first.value?.track ?? null);
const pointDetails = computed(() => {
  const { record, survey } = props;
  if (!record || !survey) return [];
  return [
    { label: 'Pėdsakai', value: formatValue(record.count) },
    { label: 'Kryptis', value: record.direction ? DIRECTIONS[record.direction] : '–' },
    { label: 'Apskaitos data', value: survey.date ?? '–' },
    { label: 'Maršrutas', value: survey.track?.routeNumber ?? '–' },
  ];
});

const weather = (row: Survey) => [
  { label: 'Oro temperatūra', value: formatValue(row.airTemperature, '°C') },
  { label: 'Po snygio', value: formatValue(row.snowedHoursAgo, 'val.') },
  { label: 'Sniego storis', value: formatValue(row.snowThickness, 'cm') },
];

const focus = () => {
  if (embedFocusAllowed(props.embed)) heading.value?.focus({ preventScroll: true });
};
onMounted(focus);
watch(() => [props.record, track.value?.id], focus, { flush: 'post' });
</script>
