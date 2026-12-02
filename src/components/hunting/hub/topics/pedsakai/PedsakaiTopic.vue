<template>
  <div
    class="hub-pedsakai"
    :class="{
      'hub-pedsakai--table': tableOpen,
      'hub-pedsakai--raised': isMobile && detent !== 'peek',
    }"
  >
    <p class="sr-only" aria-live="polite">{{ ready ? answer : '' }}</p>

    <div
      role="search"
      aria-label="Filtrai"
      class="absolute inset-x-0 z-30 flex items-center md:z-40 md:h-14 gap-2 border-b border-line bg-white px-[var(--hub-gutter,16px)]"
      :class="[
        hub.embed ? 'top-0' : 'top-14',
        isMobile && 'shadow-md',
        isMobile && (hub.embed ? 'h-[60px]' : 'h-[52px]'),
      ]"
    >
      <div ref="filterBar" class="flex min-w-0 items-center gap-2" @keydown.esc.stop="closeFilters">
        <div class="min-w-0">
          <label for="pedsakai-season" class="sr-only">{{ S.season }}</label>
          <select
            id="pedsakai-season"
            :class="[CHIP, CHIP_IDLE, isMobile ? CHIP_TOUCH : '', 'block !pr-7 font-semibold']"
            :value="season"
            @change="state.selectSeason(Number(($event.target as HTMLSelectElement).value))"
          >
            <option v-for="year in years" :key="year" :value="year">{{ seasonLabel(year) }}</option>
          </select>
        </div>
        <FilterChip
          ref="filterButton"
          :value="S.filters"
          :touch="isMobile"
          :open="filtersOpen"
          :active="!!filterCount"
          :badge="filterCount"
          :sr-label="S.filtersChip(filterCount)"
          :aria-expanded="filtersOpen"
          :aria-controls="!isMobile && filtersOpen ? 'pedsakai-filters' : undefined"
          :aria-haspopup="isMobile ? 'dialog' : undefined"
          @click="toggleFilters"
        />
        <div
          v-if="filtersOpen && !isMobile"
          id="pedsakai-filters"
          :class="[POPOVER, 'left-[var(--hub-gutter,16px)] !min-w-0 w-96 !p-4']"
        >
          <PedsakaiFilters v-bind="filterProps" @change="state.setFilter" />
          <button
            type="button"
            :class="[BTN_TEXT, 'mt-3 aria-disabled:opacity-50']"
            :aria-disabled="!filterCount"
            @click="resetFilters"
          >
            {{ S.resetFilters }}
          </button>
        </div>
      </div>
      <ViewToggle
        v-if="!hub.embed && !isMobile"
        class="ml-auto"
        :table-open="tableOpen"
        :controls="tableOpen ? 'pedsakai-table' : ''"
        :disabled="!ready"
        @update:table-open="state.selectTable"
      />
    </div>

    <FullSheet v-if="isMobile" :open="filtersOpen" :title="S.filters" @close="closeFilters">
      <PedsakaiFilters v-bind="filterProps" @change="state.setFilter" />
      <template #footer>
        <button
          type="button"
          :class="[BTN_SECONDARY, BTN_TOUCH, 'aria-disabled:opacity-50']"
          :aria-disabled="!filterCount"
          @click="resetFilters"
        >
          {{ S.resetFilters }}
        </button>
      </template>
    </FullSheet>

    <div v-if="!isMobile" class="contents">
      <PanelFrame
        :railed="railed"
        :rail-title="TOPIC_TABS.pedsakai"
        :rail-value="ready ? formatValue(summary.footprints) : ''"
      >
        <h1
          id="hub-title"
          tabindex="-1"
          class="mb-2 text-xl font-bold leading-tight text-ink focus:outline-none"
        >
          {{ QUESTION }}
        </h1>
        <PedsakaiSummary v-bind="summaryProps" v-model:show-all="showAll" @retry="retry" />
      </PanelFrame>
    </div>

    <section
      v-else-if="!tableOpen"
      id="hub-panel"
      ref="phoneSheet"
      aria-labelledby="hub-title"
      class="absolute inset-x-0 bottom-0 z-30 flex flex-col overflow-hidden rounded-t-xl bg-white shadow-[0_-2px_16px_#0002]"
      :class="{ 'transition-[height] duration-200 motion-reduce:transition-none': !dragging }"
      :style="{ height: `${sheetHeight}px` }"
    >
      <button
        ref="handle"
        type="button"
        :aria-label="SHEET_HANDLE[detent]"
        :aria-controls="selection ? 'pedsakai-mobile-detail' : 'hub-sheet-body'"
        :aria-expanded="detent !== 'peek'"
        :class="[FOCUS_RING_INSET, 'flex h-7 shrink-0 touch-none items-center justify-center']"
        @click="cycleSheet"
        @pointerdown="onDragStart"
      >
        <span class="h-1 w-9 rounded-full bg-line-strong" aria-hidden="true" />
      </button>
      <PedsakaiDetails
        v-if="selection"
        id="pedsakai-mobile-detail"
        :record="point"
        :survey="pointSurvey"
        :surveys="routeSurveys"
        phone
        :embed="hub.embed"
        @close="closeDetail"
      />
      <div
        v-else
        id="hub-sheet-body"
        class="flex min-h-0 flex-col overflow-y-auto overscroll-contain px-4"
        :class="{ 'pb-4': detent !== 'peek' }"
      >
        <div class="flex shrink-0 items-center justify-between gap-2">
          <h1
            id="hub-title"
            tabindex="-1"
            class="text-base font-bold leading-snug text-ink focus:outline-none"
          >
            {{ QUESTION }}
          </h1>
          <button
            v-if="!hub.embed"
            ref="phoneTableButton"
            type="button"
            :class="[BTN_SECONDARY, 'h-11 shrink-0']"
            :disabled="!ready"
            @click="state.selectTable(true)"
          >
            {{ S.viewTable }}
          </button>
        </div>
        <p v-if="detent === 'peek' && ready" class="mt-1 shrink-0 truncate text-sm text-ink">
          {{ answer }}
        </p>
        <button
          v-else-if="detent === 'peek' && failed"
          type="button"
          :class="[BTN_TEXT, 'self-start']"
          @click="detent = 'half'"
        >
          {{ S.topicLoadError }}
        </button>
        <PedsakaiSummary
          v-if="detent !== 'peek'"
          v-bind="summaryProps"
          v-model:show-all="showAll"
          class="mt-3"
          @retry="retry"
        />
      </div>
    </section>

    <PedsakaiTable
      v-if="tableOpen && table"
      :class="[
        'absolute bottom-0 right-0 z-30',
        isMobile
          ? 'left-0 top-[var(--hub-mobile-header)]'
          : 'left-[var(--hub-table-left)] top-[var(--hub-top)]',
      ]"
      :tables="tableList"
      :active="table"
      :season-label="seasonLabel(season)"
      :empty="empty"
      :provenance="provenance"
      :phone="isMobile"
      :embed="hub.embed"
      @close="state.selectTable(false)"
      @select="state.selectTable(true, $event)"
    />

    <PedsakaiLegend
      v-if="ready && !tableOpen && (!isMobile || detent === 'peek')"
      class="absolute bottom-[calc(var(--hub-mobile-peek,96px)+8px)] left-3 z-20 md:bottom-10 md:left-[calc(var(--hub-content-left)+8px)]"
      :records="records"
      :colors="colors"
      :phone="isMobile"
      :show-all="showAll"
    />
    <PedsakaiDetails
      v-if="selection && !isMobile && !tableOpen"
      :class="[
        FLOAT_CARD,
        'absolute right-[var(--hub-gutter)] top-[calc(var(--hub-top)+8px)] z-30 max-h-[calc(100%-var(--hub-top)-88px)] w-[360px] max-w-[calc(100vw-var(--hub-panel-w)-40px)]',
      ]"
      :record="point"
      :survey="pointSurvey"
      :surveys="routeSurveys"
      :phone="false"
      :embed="hub.embed"
      @close="closeDetail"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onClickOutside, useWindowSize } from '@vueuse/core';
import { useRoute } from 'vue-router';
import { HUB_CTX, type EmbedLiveControls } from '@/composables/hunting/hub/context';
import {
  usePedsakaiSeason,
  usePedsakaiSeasons,
} from '@/composables/hunting/hub/pedsakai/usePedsakaiData';
import {
  footprintColors,
  usePedsakaiMap,
  type Selection,
} from '@/composables/hunting/hub/pedsakai/usePedsakaiMap';
import { usePedsakaiState } from '@/composables/hunting/hub/pedsakai/usePedsakaiState';
import { formatDateTime, pluralLt, seasonLabel, seasonOfDay } from '@/utils/hunting/dates';
import { HUB_MOBILE_PEEK, isRailed, mapPadding, mobileHeader } from '@/utils/hunting/hub/layout';
import {
  EMPTY_FILTERS,
  EMPTY_SEASON,
  QUESTION,
  filterSurveys,
  formatValue,
  municipalityLabel,
} from '@/utils/hunting/hub/pedsakai/model';
import { kpis, summarize, tables } from '@/utils/hunting/hub/pedsakai/tables';
import { S, TOPIC_TABS } from '@/utils/hunting/hub/strings';
import type { Provenance } from '@/utils/hunting/hub/types';
import { embedFocusAllowed } from '@/utils/hunting/hub/embed';
import {
  BTN_SECONDARY,
  BTN_TEXT,
  BTN_TOUCH,
  CHIP,
  CHIP_IDLE,
  CHIP_TOUCH,
  FLOAT_CARD,
  FOCUS_RING_INSET,
  POPOVER,
} from '@/components/hunting/hub/shell/controls';
import { HUB_SHELL } from '@/components/hunting/hub/shell/shell';
import {
  nearestDetent,
  nextDetent,
  SHEET_HANDLE,
  useMapInert,
  useSheetDrag,
  type SheetDetent,
} from '@/components/hunting/hub/shell/sheet';
import FilterChip from '@/components/hunting/hub/shell/FilterChip.vue';
import FullSheet from '@/components/hunting/hub/shell/FullSheet.vue';
import PanelFrame from '@/components/hunting/hub/shell/PanelFrame.vue';
import ViewToggle from '@/components/hunting/hub/shell/ViewToggle.vue';
import PedsakaiDetails from './PedsakaiDetails.vue';
import PedsakaiFilters from './PedsakaiFilters.vue';
import PedsakaiLegend from './PedsakaiLegend.vue';
import PedsakaiTable from './PedsakaiTable.vue';
import PedsakaiSummary from './PedsakaiSummary.vue';

const hub = inject(HUB_CTX)!;
const shell = inject(HUB_SHELL)!;
const isMobile = hub.isMobile;
const route = useRoute();
const { height } = useWindowSize();

const currentSeason = seasonOfDay(hub.today);
const state = usePedsakaiState(currentSeason);
const { season, interval, filters, table } = state;
const seasonsApi = usePedsakaiSeasons();
const seasonApi = usePedsakaiSeason(() => season.value);
const years = computed(() =>
  [...new Set([currentSeason, season.value, ...(seasonsApi.data.value ?? [])])].sort(
    (a, b) => b - a,
  ),
);
const ready = computed(
  () => seasonsApi.phase.value === 'ready' && seasonApi.phase.value === 'ready',
);
const failed = computed(
  () => seasonsApi.phase.value === 'error' || seasonApi.phase.value === 'error',
);
const tableOpen = computed(() => ready.value && table.value !== null);
const railed = computed(() => isRailed(shell.width.value, tableOpen.value, hub.embed));
const data = computed(() => (ready.value ? seasonApi.data.value : null));
const showAll = ref(false);
const colors = computed(() => footprintColors(data.value?.records ?? []));

const surveys = computed(() =>
  filterSurveys(data.value?.surveys ?? [], filters.value, season.value),
);
const summary = computed(() => summarize(surveys.value, filters.value.animal));
const tiles = computed(() => kpis(summary.value));
const tableList = computed(() => tables(surveys.value, summary.value, season.value));
const empty = computed(() => (data.value?.surveys.length ? EMPTY_FILTERS : EMPTY_SEASON));
const answer = computed(() => {
  if (!surveys.value.length) return empty.value;
  const n = summary.value.footprints;
  const verb = pluralLt(n, ['suskaičiuotas', 'suskaičiuoti', 'suskaičiuota']);
  const noun = pluralLt(n, ['pėdsakas', 'pėdsakai', 'pėdsakų']);
  return `Apskaitose ${verb} ${formatValue(n)} ${noun}.`;
});

const all = computed(() => summarize(data.value?.surveys ?? [], null));
const places = computed(() => {
  const values = (data.value?.surveys ?? []).flatMap((row) =>
    row.municipality ? [[row.municipality.id, row.municipality] as const] : [],
  );
  return [...new Map(values).values()]
    .map((place) => ({ id: place.id, name: municipalityLabel(place)! }))
    .sort((a, b) => a.name.localeCompare(b.name, 'lt'));
});
const filterProps = computed(() => ({
  interval: interval.value,
  filters: filters.value,
  species: all.value.species,
  places: places.value,
  phone: isMobile.value,
}));
const filterCount = computed(() => {
  const { from, to, status, animal, municipality, search } = filters.value;
  return [
    from !== interval.value.from || to !== interval.value.to,
    status,
    animal,
    municipality,
    search,
  ].filter(Boolean).length;
});
function resetFilters() {
  if (filterCount.value) state.resetFilters();
}

const filterBar = ref<HTMLElement | null>(null);
const filterButton = ref<{ focus(): void } | null>(null);
const filtersOpen = ref(false);
function closeFilters() {
  if (!filtersOpen.value) return;
  filtersOpen.value = false;
  nextTick(() => filterButton.value?.focus());
}
function toggleFilters() {
  if (filtersOpen.value) closeFilters();
  else filtersOpen.value = true;
}
onClickOutside(filterBar, () => {
  if (!isMobile.value) filtersOpen.value = false;
});

const selection = ref<Selection | null>(null);
const surveysById = computed(() => new Map(surveys.value.map((row) => [row.id, row])));
const records = computed(() =>
  (data.value?.records ?? []).filter(
    (item) =>
      surveysById.value.has(item.surveyId) &&
      (filters.value.animal === null || filters.value.animal === item.animalId),
  ),
);
const point = computed(() =>
  selection.value && 'record' in selection.value ? selection.value.record : null,
);
const pointSurvey = computed(() =>
  point.value ? (surveysById.value.get(point.value.surveyId) ?? null) : null,
);
const routeSurveys = computed(() =>
  selection.value && 'trackId' in selection.value
    ? (summary.value.tracks.get(selection.value.trackId) ?? [])
    : [],
);
watch(surveys, () => (selection.value = null));

const phoneSheet = ref<HTMLElement | null>(null);
const detent = ref<SheetDetent>('peek');
const fullHeight = () => height.value - mobileHeader(hub.embed);
const halfHeight = () => Math.min(height.value / 2, fullHeight());
function settleSheet(next: SheetDetent) {
  if (next === 'peek') selection.value = null;
  detent.value = next;
}
const { dragging, dragHeight, onDragStart, consumeClick } = useSheetDrag({
  sheet: phoneSheet,
  max: fullHeight,
  onEnd: (next) => settleSheet(nearestDetent(next, fullHeight())),
});
const handle = ref<HTMLButtonElement | null>(null);
const phoneTableButton = ref<HTMLButtonElement | null>(null);
const sheetHeight = computed(
  () =>
    dragHeight.value ??
    (detent.value === 'full'
      ? fullHeight()
      : detent.value === 'half'
        ? halfHeight()
        : HUB_MOBILE_PEEK),
);

function closeDetail() {
  selection.value = null;
  nextTick(() => {
    if (!embedFocusAllowed(hub.embed)) return;
    if (isMobile.value) handle.value?.focus({ preventScroll: true });
    else shell.focusHeading();
  });
}

function cycleSheet() {
  if (consumeClick()) return;
  settleSheet(nextDetent(detent.value));
}
watch(selection, (picked) => {
  if (isMobile.value) detent.value = picked ? 'half' : 'peek';
});
watch(tableOpen, (open) => {
  if (open) {
    selection.value = null;
    detent.value = 'peek';
  } else if (isMobile.value && embedFocusAllowed(hub.embed)) {
    nextTick(() => {
      if (document.activeElement === document.body)
        (phoneTableButton.value ?? handle.value)?.focus();
    });
  }
});
watch([failed, data], ([error, seasonData]) => {
  if (isMobile.value && (error || seasonData?.surveys.length === 0)) detent.value = 'half';
});

const mapVisible = computed(
  () => !tableOpen.value && !(isMobile.value && (detent.value === 'full' || filtersOpen.value)),
);
useMapInert(computed(() => !mapVisible.value));
usePedsakaiMap({
  data,
  byTrack: computed(() => summary.value.tracks),
  records,
  colors,
  selection,
  showAll,
  visible: mapVisible,
  padding: computed(() => mapPadding(shell.width.value, tableOpen.value, hub.embed)),
  hasUrlPosition: () => !!route.query.x && !!route.query.y,
  answer: computed(() => (ready.value ? answer.value : QUESTION)),
});

const provenance = computed<Provenance>(() => {
  const at = data.value?.generatedAt;
  return {
    kind: 'live',
    asOf: '',
    text: at ? `Duomenys atnaujinti ${formatDateTime(new Date(at))} · BĮIP` : 'BĮIP',
  };
});

const summaryProps = computed(() => ({
  ready: ready.value,
  failed: failed.value,
  answer: answer.value,
  tiles: surveys.value.length ? tiles.value : [],
  provenance: provenance.value,
  phone: isMobile.value,
  embed: hub.embed,
}));

const liveControls: EmbedLiveControls = {
  setTableOpen: state.selectTable,
  table: computed(() => (tableOpen.value ? table.value : null)),
  hasTable: ready,
  provenance: computed(() => ({
    kind: 'live',
    asOf: null,
    text: ready.value ? provenance.value.text : undefined,
  })),
};
onMounted(() => {
  hub.embedLive.value = liveControls;
  shell.shareOverride.value = state.shareUrl;
});
onBeforeUnmount(() => {
  if (hub.embedLive.value === liveControls) hub.embedLive.value = null;
  if (shell.shareOverride.value === state.shareUrl) shell.shareOverride.value = null;
});

function retry() {
  if (seasonsApi.phase.value === 'error') seasonsApi.reload();
  if (seasonApi.phase.value === 'error') seasonApi.reload();
}
</script>

<style>
.hunting-hub:has(.hub-pedsakai--table) .hub-map {
  visibility: hidden;
}
.hunting-hub--mobile:has(.hub-pedsakai) #mapControlsRT {
  transform: translateY(var(--hub-mobile-header));
}
.hunting-hub--mobile:has(.hub-pedsakai--raised) .rightBottom {
  transform: translateY(-50vh);
}
.hunting-hub--mobile:has(.hub-pedsakai--raised) .bottomLeft {
  transform: translateY(calc(-50vh - 8px));
}
</style>
