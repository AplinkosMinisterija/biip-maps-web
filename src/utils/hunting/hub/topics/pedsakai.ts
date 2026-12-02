import { seasonOfDay } from '@/utils/hunting/dates';
import { QUESTION } from '../pedsakai/model';
import { ABOUT_LOCALE_RULE, TOPIC_SUBTITLES, TOPIC_TABS } from '../strings';
import type { TopicDef } from '../types';
import { PEDSAKAI_TABLES } from '../url';

const pedsakai: TopicDef = {
  id: 'pedsakai',
  tab: TOPIC_TABS.pedsakai,
  menuSubtitle: TOPIC_SUBTITLES.pedsakai,
  kind: 'live',
  files: [],
  seasons: () => [],
  seasonState: () => 'vyksta',
  defaultSeason: (_meta, today) => seasonOfDay(today),
  dims: [],
  defaultTable: PEDSAKAI_TABLES[0],
  overview: (_data, today) => ({
    topic: 'pedsakai',
    title: TOPIC_TABS.pedsakai,
    question: QUESTION,
    season: seasonOfDay(today),
    state: 'vyksta',
    answer: 'Apskaitų maršrutai, būsenos ir žiemą aptikti gyvūnų pėdsakai.',
  }),
  about: {
    source: [
      'Nuo 2026/27 sezono duomenys skelbiami iš BĮIP Medžioklės sistemos. Ankstesnių sezonų duomenys buvo skelbiami BIOMON.',
    ],
    meaning: [
      'Viena lentelės „Apskaitos“ eilutė reiškia vieną apskaitą medžioklės plotų vieneto (MPV) maršrute.',
      'Taškas žemėlapyje žymi vieną įrašą su vieta, rūšimi, pėdsakų skaičiumi ir kryptimi, jei ji nurodyta. Suvestinėse įtraukti ir įrašai be taškų.',
      'Maršruto spalva rodo naujausios apskaitos, atitinkančios pasirinktus filtrus, būseną.',
      'Suplanuotoms apskaitoms rodoma tik diena. Datos ir laikai pateikiami Lietuvos laiku.',
    ],
    missing: ['Vykdytojų vardai ir kontaktai, pastabos, komentarai ir nuotraukos neskelbiami.'],
    compare: [],
  },
  aboutCommon: [ABOUT_LOCALE_RULE],
};

export default pedsakai;
