import { computed } from 'vue';
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router';
import { isValidDay, seasonInterval } from '@/utils/hunting/dates';
import { seasonKey, parseSeasonKey } from '@/utils/hunting/hub/time';
import {
  PEDSAKAI_KEYS,
  PEDSAKAI_SEARCH,
  PEDSAKAI_TABLES,
  queryString,
} from '@/utils/hunting/hub/url';
import { parseStatus, type Filters } from '@/utils/hunting/hub/pedsakai/model';

const positiveId = (value: string | undefined) => {
  const id = Number(value);
  return value && /^\d+$/.test(value) && Number.isSafeInteger(id) && id > 0 ? id : null;
};

const validSearch = (query: string) => {
  const value = query.trim().slice(0, 80);
  return PEDSAKAI_SEARCH.test(value) ? value : '';
};

export function usePedsakaiState(currentSeason: number) {
  const route = useRoute();
  const router = useRouter();
  const query = (key: string) => queryString(route.query, key);
  const season = computed(() => parseSeasonKey(query('sezonas')) ?? currentSeason);
  const interval = computed(() => seasonInterval(season.value));
  const filters = computed<Filters>(() => {
    const { from: start, to: end } = interval.value;
    const dayInSeason = (day: unknown): day is string =>
      isValidDay(day) && day >= start && day <= end;
    const nuo = query('nuo');
    const iki = query('iki');
    const from = dayInSeason(nuo) ? nuo : start;
    const to = dayInSeason(iki) ? iki : end;
    return {
      from: from <= to ? from : start,
      to: from <= to ? to : end,
      status: parseStatus(query('busena')),
      animal: positiveId(query('pedsaku-rusis')),
      municipality: positiveId(query('sav')),
      search: validSearch(query('marsrutas') ?? ''),
    };
  });

  const defaultTable = PEDSAKAI_TABLES[0];
  const table = computed(() => {
    const pick = query('lentele');
    return pick && PEDSAKAI_TABLES.includes(pick) ? pick : null;
  });

  function write(patch: LocationQueryRaw) {
    if (query('tema') !== 'pedsakai') return;
    void router.replace({ query: { ...route.query, ...patch } });
  }

  return {
    season,
    interval,
    filters,
    table,
    selectSeason: (year: number) =>
      write({
        sezonas: year === currentSeason ? undefined : seasonKey(year),
        nuo: undefined,
        iki: undefined,
        sav: undefined,
        'pedsaku-rusis': undefined,
      }),
    selectTable(open: boolean, requested?: string) {
      const next =
        requested && PEDSAKAI_TABLES.includes(requested)
          ? requested
          : (table.value ?? defaultTable);
      write({ lentele: open ? next : undefined });
    },
    setFilter(
      key: 'nuo' | 'iki' | 'busena' | 'pedsaku-rusis' | 'sav' | 'marsrutas',
      value: string,
    ) {
      if (key === 'nuo' && isValidDay(value) && value > filters.value.to) return;
      if (key === 'iki' && isValidDay(value) && value < filters.value.from) return;
      write({ [key]: (key === 'marsrutas' ? validSearch(value) : value) || undefined });
    },
    resetFilters() {
      write(
        Object.fromEntries(
          PEDSAKAI_KEYS.filter((key) => key !== 'sezonas' && key !== 'lentele').map((key) => [
            key,
            undefined,
          ]),
        ),
      );
    },
    shareUrl() {
      const url = new URL(window.location.href);
      url.searchParams.delete('embed');
      url.searchParams.delete('parent');
      url.searchParams.set('sezonas', seasonKey(season.value));
      return url.href;
    },
  };
}
