import { ref, shallowRef, watch } from 'vue';
import { medziokleApiHost } from '@/config';
import { parseSeasonData, parseSeasonList } from '@/utils/hunting/hub/pedsakai/model';

function usePublicData<T>(path: () => string, parse: (data: unknown, path: string) => T) {
  const phase = ref<'loading' | 'ready' | 'error'>('loading');
  const data = shallowRef<T | null>(null);
  const attempts = ref(0);
  const endpoint = `${medziokleApiHost}/footprintSurveys/public`;

  watch(
    [path, attempts],
    async ([suffix], _, onCleanup) => {
      const request = new AbortController();
      let active = true;
      const timer = setTimeout(() => request.abort(), 15_000);
      onCleanup(() => {
        active = false;
        clearTimeout(timer);
        request.abort();
      });
      phase.value = 'loading';
      data.value = null;
      try {
        const response = await fetch(endpoint + suffix, { signal: request.signal });
        if (!response.ok) throw new Error('Public footprint request failed');
        const result = parse(await response.json(), suffix);
        if (!active) return;
        data.value = result;
        phase.value = 'ready';
      } catch {
        if (active) phase.value = 'error';
      } finally {
        clearTimeout(timer);
      }
    },
    { immediate: true },
  );
  return { data, phase, reload: () => attempts.value++ };
}

export const usePedsakaiSeasons = () => usePublicData(() => '/seasons', parseSeasonList);

export const usePedsakaiSeason = (season: () => number) =>
  usePublicData(
    () => `?season=${season()}`,
    (payload, suffix) => parseSeasonData(payload, Number(suffix.slice('?season='.length))),
  );
