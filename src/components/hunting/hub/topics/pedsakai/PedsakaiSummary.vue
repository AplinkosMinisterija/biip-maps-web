<template>
  <div class="space-y-3">
    <template v-if="ready">
      <AnswerBlock :answer="answer" />
      <KpiStrip :kpis="tiles" :large="phone" />
      <label class="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          :class="CHECK"
          :checked="showAll"
          @change="emit('update:showAll', ($event.target as HTMLInputElement).checked)"
        />
        Rodyti visus apskaitų maršrutus
      </label>
      <ProvenanceLine v-if="!embed" :provenance="provenance" :large="phone" />
    </template>
    <div
      v-else-if="failed"
      role="alert"
      class="space-y-3 rounded-lg border border-line bg-page p-3"
    >
      <p class="text-sm text-ink">{{ S.loadError }}</p>
      <button type="button" :class="[BTN_PRIMARY, phone ? BTN_TOUCH : '']" @click="emit('retry')">
        {{ S.retry }}
      </button>
    </div>
    <p v-else role="status" class="text-sm text-ink-muted">{{ S.loading }}</p>
  </div>
</template>

<script setup lang="ts">
import AnswerBlock from '@/components/hunting/hub/shell/AnswerBlock.vue';
import KpiStrip from '@/components/hunting/hub/shell/KpiStrip.vue';
import ProvenanceLine from '@/components/hunting/hub/shell/ProvenanceLine.vue';
import { BTN_PRIMARY, BTN_TOUCH, CHECK } from '@/components/hunting/hub/shell/controls';
import { S } from '@/utils/hunting/hub/strings';
import type { KpiDef, Provenance } from '@/utils/hunting/hub/types';

defineProps<{
  ready: boolean;
  failed: boolean;
  answer: string;
  tiles: KpiDef[];
  showAll: boolean;
  provenance: Provenance;
  phone: boolean;
  embed: boolean;
}>();
const emit = defineEmits(['update:showAll', 'retry']);
</script>
