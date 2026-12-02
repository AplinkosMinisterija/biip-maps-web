<template>
  <section
    id="pedsakai-table"
    class="flex min-h-0 flex-col overflow-y-auto overscroll-contain bg-white px-4 pb-4 text-ink"
    aria-label="Pėdsakų sniege apskaitų lentelės"
    @keydown.esc.stop="emit('close')"
  >
    <div
      class="sticky top-0 z-[35] flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line bg-white py-2"
    >
      <TableTabs
        ref="tabs"
        :tables="tables"
        :active="table.id"
        id-prefix="pedsakai"
        @select="emit('select', $event)"
      />
      <div class="ml-auto flex items-center gap-1">
        <CsvButton
          :table="table"
          :caption="caption"
          :sort="sort"
          :provenance="provenance"
          :compact="phone"
        />
        <button
          type="button"
          :aria-label="S.close"
          :class="[ICON_BTN, phone ? ICON_BTN_TOUCH : '']"
          @click="emit('close')"
        >
          ✕
        </button>
      </div>
    </div>
    <div
      :id="`pedsakai-panel-${table.id}`"
      :aria-labelledby="`pedsakai-tab-${table.id}`"
      role="tabpanel"
      class="mt-3 min-h-0"
      :class="{ 'flex-1': !phone }"
    >
      <p v-if="!table.rows.length" class="text-sm text-ink-muted">{{ emptyMessage }}</p>
      <CardList
        v-else-if="phone"
        v-model:sort="sort"
        :table="table"
        :caption="caption"
        class="[&_dl>div]:block [&_dd]:break-words [&_dd]:text-left"
      />
      <DataTable v-else v-model:sort="sort" :table="table" :caption="caption" fill />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ICON_BTN, ICON_BTN_TOUCH } from '@/components/hunting/hub/shell/controls';
import TableTabs from '@/components/hunting/hub/table/TableTabs.vue';
import CsvButton from '@/components/hunting/hub/table/CsvButton.vue';
import DataTable from '@/components/hunting/hub/table/DataTable.vue';
import CardList from '@/components/hunting/hub/table/CardList.vue';
import type { SortState } from '@/components/hunting/hub/table/sort';
import { embedFocusAllowed } from '@/utils/hunting/hub/embed';
import { S } from '@/utils/hunting/hub/strings';
import type { Provenance, TableDef } from '@/utils/hunting/hub/types';

const props = defineProps<{
  tables: TableDef[];
  active: string;
  seasonLabel: string;
  empty: string;
  provenance: Provenance;
  phone: boolean;
  embed: boolean;
}>();
const emit = defineEmits(['close', 'select']);
const table = computed(
  () => props.tables.find((item) => item.id === props.active) ?? props.tables[0],
);
const emptyMessage = computed(() =>
  table.value.id === 'rusys' && props.tables[0].rows.length
    ? 'Šiose apskaitose pėdsakų duomenų nėra.'
    : props.empty,
);
const caption = computed(() => `${table.value.label} · ${props.seasonLabel}`);
const sorts = ref<Record<string, SortState | null>>({});
const sort = computed({
  get: () => sorts.value[table.value.id] ?? null,
  set: (value) => (sorts.value[table.value.id] = value),
});
const tabs = ref<{ focusActive(): void } | null>(null);
onMounted(() => {
  if (embedFocusAllowed(props.embed)) tabs.value?.focusActive();
});
</script>
