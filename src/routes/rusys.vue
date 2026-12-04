<template>
  <div>
    <UiMap
      :show-scale-line="true"
      :show-coordinates="true"
      :show-search="true"
      :is-preview="isPreview"
      :attribution-options="{
        collapsible: !isPreview || !isScreenshot,
      }"
      @search="filtersStore.search = $event"
    >
      <template #filters>
        <UiButtonIcon icon="filter" @click="filtersStore.toggle('filters')" />
        <UiButtonIcon icon="layers" @click="filtersStore.toggle('layers')" />
        <UiMapMeasure />
        <UiMapDownload name="Rūšys" />
        <UiBox v-if="config.user.isUser && !config.user.isExpert">
          <UiInputCheckbox v-model="config.srisShowAllPlaces" @change="toggleAmateurLayers">
            Rodyti visas radavietes
          </UiInputCheckbox>
        </UiBox>
        <UiBox v-if="canShowOwnDataBox">
          <UiInputCheckbox @change="toggleOwnData">
            Rodyti tik mano pateiktus duomenis
          </UiInputCheckbox>
        </UiBox>
        <UiBox v-if="canShowPlaceBox">
          <UiInputCheckbox v-model="showPlaceChecked" @change="showPlace">
            Rodyti tik šią radavietę.
          </UiInputCheckbox>
        </UiBox>

        <UiBox v-if="canShowGridBox">
          <UiInputCheckbox @change="toggleGrid">Išjungti gardelę</UiInputCheckbox>
        </UiBox>
      </template>
      <template v-if="filtersStore.active" #filtersContent>
        <UiMapLayerToggle
          v-if="filtersStore.isActive('layers')"
          :layers="toggleLayers"
          @change="onChangeSublayers"
        />
        <RusysFilters v-else-if="filtersStore.isActive('filters')" />
        <Search
          v-else-if="filtersStore.isActive('search')"
          :search-point="true"
          :search-line="true"
          :search-polygon="true"
          :value="filtersStore.search"
          :types="['geoportal', 'boundaries.parcels']"
          @select="selectSearch"
        />
      </template>

      <template #sidebar>
        <UiSidebarFeatures
          :features="selectedFeatures"
          title="Identifikuoti objektai"
          type="rusys"
        />
      </template>
    </UiMap>
    <UiModal ref="emptyModalRef" title="Nerasta">
      <p>Pagal pateiktą užklausą radaviečių šiuo metu nėra.</p>
    </UiModal>
    <FeaturesPopupClick />
  </div>
</template>
<script setup lang="ts">
import { useFiltersStore } from '@/stores/filters';
import {
  gamtotvarkaService,
  geoportalForestCadastre,
  geoportalForestResources,
  geoportalGrpk,
  geoportalOrto,
  geoportalOrto2021,
  geoportalTopo,
  geoportalTopoGray,
  highlightLayerRusys,
  invaService,
  municipalitiesService,
  parseRouteParams,
  rcParcelsService,
  rusysGridService,
  rusysRequestService,
  rusysSelectedHighlightLayer,
  rusysService,
  srisAccessService,
  srisPrivateService,
  srisService,
  stvkEbBuveines,
  stvkService,
  sznsPievosPelkes,
  uetkService,
  validateSrisAuth,
} from '@/utils';
import { computed, inject, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import { rusysApiHost } from '@/config';
import { useConfigStore } from '@/stores/config';
import { getItemsByRequest, getOwnItems } from '@/utils/requests/rusys';

const GRID_TO_SERVICE_LEVEL = 5;
const filtersStore = useFiltersStore();
const mapLayers: any = inject('mapLayers');
const events: any = inject('events');
const eventBus: any = inject('eventBus');
const postMessage: any = inject('postMessage');
const $route = useRoute();
const emptyModalRef = ref();
const showPlaceChecked = ref(true);
const config = useConfigStore();
const isPreview = ref(false);
const selectedFeatures = ref([] as any[]);
const mapDraw = computed(() => mapLayers.getDraw());

const query = parseRouteParams($route.query, [
  'place',
  'kingdom',
  'species',
  'type',
  'auth',
  'informationalForm',
  'preview',
  'amateur',
  'request',
  'screenshot',
  'hideGrid',
  'selectPlace',
  'batch',
]);

const isVisibleSrisLayer = ref(true);
const isVisibleRusysLayer = ref(true);

srisService.layer.on('change:visible', () => {
  isVisibleSrisLayer.value = mapLayers.isVisible(srisService.id);
});
rusysService.layer.on('change:visible', () => {
  isVisibleRusysLayer.value = mapLayers.isVisible(rusysService.id);
});

if (query.type === 'sris') {
  mapLayers.toggleVisibility(invaService.id, false);
} else if (query.type === 'inva') {
  mapLayers.toggleVisibility(srisService.id, false);
}

config.setSrisToken(query.auth);
const user = await validateSrisAuth(query.auth);

if (!user && query.auth) {
  postMessage('auth', { valid: false });
  window.location.href = '/rusys';
}

config.setRusysUser(user || {});

if (user?.type !== 'ADMIN' && !user?.isExpert) {
  const sublayers: any[] = invaService.sublayers.filter((s) =>
    [
      'radavietes_svetimzemes',
      'stebejimai_tyrineta_nerasta_svetimzemes',
      'stebejimai_pavieniai_svetimzemes',
    ].includes(s.value),
  );

  sublayers.forEach((sublayer) => {
    if (sublayer?.name) {
      sublayer.isHidden = true;
    }
  });
}

isPreview.value = !!query.preview;
const isScreenshot = ref(!!query.screenshot);

const userCanSeeBoxes = computed(
  () =>
    (config.user.isAdmin || config.user.isExpert || !isVisibleSrisLayer.value) &&
    isVisibleRusysLayer.value,
);

const canShowPlaceBox = computed(() => userCanSeeBoxes.value && !!query.place);

const canShowGridBox = computed(() => userCanSeeBoxes.value);

const canShowOwnDataBox = computed(
  () =>
    config.user.isUser &&
    !config.user.isExpert &&
    !query.place &&
    !query.request &&
    !query.informationalForm,
);

const filtersPlacesGrid = computed(() =>
  mapLayers
    .filters(rusysGridService.id)
    .onAll(['radavietes', 'radavietes_invazines', 'radavietes_svetimzemes']),
);
const filtersPlacesSris = computed(() => mapLayers.filters(srisService.id).on('radavietes'));
const invaInformationalLayers = [
  'stebejimai_pavieniai_invazines',
  'stebejimai_pavieniai_svetimzemes',
];
const filtersPlacesInva = computed(() =>
  mapLayers
    .filters(invaService.id)
    .onAll([
      'radavietes_invazines',
      'radavietes_svetimzemes',
      'stebejimai_tyrineta_nerasta_svetimzemes',
      'stebejimai_tyrineta_nerasta_invazines',
      'stebejimai_pavieniai_invazines',
      'stebejimai_pavieniai_svetimzemes',
    ]),
);
const filters = computed(() =>
  mapLayers
    .filters(rusysService.id)
    .onAll([
      'radavietes',
      'stebejimai_interpretuojami',
      'stebejimai_tyrineta_nerasta_invazines',
      'stebejimai_tyrineta_nerasta_svetimzemes',
      'stebejimai_pavieniai_invazines',
      'stebejimai_pavieniai_svetimzemes',
      'radavietes_invazines',
      'radavietes_svetimzemes',
    ]),
);
const filtersSrisInformational = computed(() =>
  mapLayers.filters(srisService.id).on('stebejimai_interpretuojami'),
);
// A service-wide filter would reach the radavietės layers too, where the same id means a place.
const filtersInvaInformational = computed(() =>
  invaInformationalLayers.map((layer: string) => mapLayers.filters(invaService.id).on(layer)),
);
const toggleLayers = [
  rusysService,
  uetkService,
  stvkService,
  stvkEbBuveines,
  municipalitiesService,
  geoportalGrpk,
  geoportalForestResources,
  geoportalForestCadastre,
  sznsPievosPelkes,
  gamtotvarkaService,
  geoportalOrto2021,
  rcParcelsService,
];

const filterById = (key: string, id: any) => {
  filtersPlacesInva.value.set(key, id);
  filtersPlacesSris.value.set(key, id);
  filtersPlacesGrid.value.set(key, id);
};

if (query.place) filterById('id', query.place);
if (query.kingdom) {
  filterById('kingdomId', query.kingdom);
  filtersSrisInformational.value.set('kingdomId', query.kingdom);
}
if (query.species) {
  filterById('speciesId', query.species);
  filtersSrisInformational.value.set('speciesId', query.species);
}
if (query.informationalForm) {
  filtersSrisInformational.value.set('id', query.informationalForm);
  filtersInvaInformational.value.forEach((filter: any) =>
    filter.set('id', query.informationalForm),
  );
  filtersPlacesGrid.value.set('forms', query.informationalForm);
}
if (query.request) {
  // toggle all
  mapLayers.setSublayers(invaService.id, ['radavietes_invazines', 'radavietes_svetimzemes']);

  rusysRequestService.layer.set('url', `${rusysApiHost}/maps/requests/${query.request}/geom`);
  const itemsByRequest = await getItemsByRequest(query.request);

  const getIdInValue = (items: number[]) => {
    if (!items?.length) return [-1];
    return items;
  };

  filterById('id', { $in: getIdInValue(itemsByRequest.places) });
  filtersSrisInformational.value.set('id', { $in: getIdInValue(itemsByRequest.forms) });
  filtersPlacesGrid.value.set('forms', { $in: getIdInValue(itemsByRequest.forms) });
}
function toggleGrid(value: boolean) {
  const level = value ? Number.NEGATIVE_INFINITY : GRID_TO_SERVICE_LEVEL;

  mapLayers.applyZoomLevel([rusysGridService.id], [srisPrivateService.id, invaService.id], level);
}

async function showPlace(value: boolean) {
  if (value) {
    filterById('id', query.place);
    mapLayers.updateLayerQuery(rusysService.id);
    await mapLayers.zoom(rusysService.id);
  } else {
    filtersPlacesInva.value.clear();
    filtersPlacesSris.value.clear();
    filtersPlacesGrid.value.clear();
  }
}

async function toggleOwnData(value: boolean) {
  const invaPlacesLayers = ['radavietes_invazines', 'radavietes_svetimzemes'];
  const invaFormsLayers = [
    'stebejimai_tyrineta_nerasta_invazines',
    'stebejimai_tyrineta_nerasta_svetimzemes',
    ...invaInformationalLayers,
  ];
  const placesFilters = [
    filtersPlacesSris.value,
    ...invaPlacesLayers.map((layer) => mapLayers.filters(invaService.id).on(layer)),
  ];
  const formsFilters = [
    filtersSrisInformational.value,
    ...invaFormsLayers.map((layer) => mapLayers.filters(invaService.id).on(layer)),
  ];

  if (value) {
    const own = await getOwnItems(config.srisHeaders);
    const toIdIn = (ids: number[]) => ({ $in: ids?.length ? ids : [-1] });

    placesFilters.forEach((filter) => filter.set('id', toIdIn(own?.places)));
    formsFilters.forEach((filter) => filter.set('id', toIdIn(own?.forms)));
    filtersPlacesGrid.value.set('id', toIdIn(own?.places));
    filtersPlacesGrid.value.set('forms', toIdIn(own?.forms));
  } else {
    [...placesFilters, ...formsFilters].forEach((filter) => filter.remove('id'));
    filtersPlacesGrid.value.remove('id');
    filtersPlacesGrid.value.remove('forms');
  }

  mapLayers.updateLayerQuery(rusysService.id);
  mapLayers.updateLayerQuery(rusysGridService.id);
}

const toggleAmateurLayers = (value: boolean) => {
  mapLayers.toggleVisibility(srisAccessService.id, !value);
  togglePrivateSrisService(!value);
  mapLayers.updateLayerQuery(srisService.id);
  mapLayers.updateLayerQuery(rusysGridService.id);
};

events.on('filter', ({ places, species, kingdoms, classes, phylums, zoom }: any) => {
  // todo: fix
  const setData = (key: string, items: any, filtersInstance: any = filters) => {
    if (Array.isArray(items)) {
      items = { $in: items };
    }
    filtersInstance.value.set(key, items);
  };
  filters.value.clear();

  if (places) setData('id', places, filtersPlacesSris);
  if (species) setData('speciesId', species);
  if (kingdoms) setData('kingdomId', kingdoms);
  if (classes) setData('classId', classes);
  if (phylums) setData('phylumId', phylums);
  if (zoom) mapLayers.zoom(rusysService.id);
});

function togglePrivateSrisService(show: boolean) {
  const level = show ? GRID_TO_SERVICE_LEVEL : Number.POSITIVE_INFINITY;

  mapLayers.applyZoomLevel([rusysGridService.id], [srisPrivateService.id, invaService.id], level);

  mapLayers.toggleVisibility(srisPrivateService.id, show);
}

const highlightLayerName = highlightLayerRusys.id;

mapLayers
  .addBaseLayer(geoportalTopoGray.id)
  .addBaseLayer(geoportalTopo.id)
  .addBaseLayer(geoportalOrto.id)
  .add(geoportalOrto2021.id, { isHidden: true })
  .add(rcParcelsService.id, { isHidden: true })
  .add(stvkService.id, { isHidden: true })
  .add(stvkEbBuveines.id, { isHidden: true })
  .add(geoportalForestResources.id, { isHidden: true })
  .add(geoportalForestCadastre.id, { isHidden: true })
  .add(geoportalGrpk.id, { isHidden: true })
  .add(uetkService.id, { isHidden: true })
  .add(municipalitiesService.id, { isHidden: true })
  .add(sznsPievosPelkes.id, { isHidden: true })
  .add(gamtotvarkaService.id, { isHidden: true })
  .add(rusysService.id)
  .enableLocationTracking()
  .click(async ({ coordinate }: any) => {
    selectedFeatures.value = [];
    eventBus.emit('uiSidebar', { open: false });
    mapLayers.highlightFeatures(null, { layer: highlightLayerName });
    mapLayers.highlightFeatures(null, { layer: rusysSelectedHighlightLayer.id });
    mapLayers.getFeatureInfo(rusysService.id, coordinate, ({ properties, geometries }: any) => {
      if (properties.length === geometries.length) {
        properties.forEach((p: any, i: number) => (p._geometry = geometries[i]));
      }
      selectedFeatures.value.push(...properties);
      mapLayers.highlightFeatures(geometries, {
        merge: true,
        layer: highlightLayerName,
      });
      eventBus.emit('uiSidebar', { open: !!selectedFeatures.value.length });
    });
  })
  .toggleVisibility(srisAccessService.id, !!query.amateur && !!user);

if (query.place || query.selectPlace) {
  mapLayers.setSublayers(srisService.id, 'radavietes');
  mapLayers.setSublayers(invaService.id, ['radavietes_invazines', 'radavietes_svetimzemes']);
} else if (query.informationalForm) {
  mapLayers.setSublayers(srisService.id, 'stebejimai_interpretuojami');
  mapLayers.setSublayers(invaService.id, invaInformationalLayers);
}

mapLayers
  .filters(rusysGridService.id)
  .on('all')
  .set('layers', mapLayers.getInnerVisibleLayers(rusysService.id));

mapLayers.updateLayerQuery(rusysService.id);

events.on('geom', (data: any) => {
  mapLayers.zoomToFeatureCollection(data, { addStroke: true });
});

watch(isVisibleSrisLayer, (value) => togglePrivateSrisService(!value || !!user), {
  immediate: true,
});

function onChangeSublayers(layer: any) {
  function getTopParent(layer: any): any {
    if (layer.parent) return getTopParent(layer.parent);
    return layer;
  }

  const topParent = getTopParent(layer);

  if (topParent?.id !== rusysService?.id) return;

  mapLayers
    .filters(rusysGridService.id)
    .on('all')
    .set('layers', mapLayers.getInnerVisibleLayers(rusysService.id));
}

if (query.place || query.informationalForm) {
  await mapLayers.zoom(rusysService.id);
}

const hasFeatures = (result: unknown): boolean =>
  Array.isArray(result) ? result.some(hasFeatures) : !!result;

if (query.screenshot && query.batch) {
  window.__screenshotBatch = {
    async show({ place }: { place: number }) {
      filterById('id', place);
      mapLayers.updateLayerQuery(rusysService.id);
      mapLayers.updateLayerQuery(rusysGridService.id);
      const zoomed = await mapLayers.zoom(rusysService.id);
      // A place QGIS does not draw leaves a fresh page at the whole-country view, not at the previous place.
      if (!hasFeatures(zoomed)) mapLayers.centerMap();
    },
  };
}

if ((query.hideGrid || query.request) && user) {
  toggleGrid(true);
  // do not await this
  await mapLayers.zoom(rusysRequestService.id, { zoomEmptyFilters: true });
}

const selectSearch = (match: any) => {
  if (!match?.geom) return;

  filtersStore.clearSearch();
  mapLayers.zoomToFeatureCollection(match.geom);
  mapDraw.value.setFeatures(match.geom);
};
</script>
