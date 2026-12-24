import {withIndonesian} from './indonesian';
import type {Language} from './languages';

/** Names of the Equipment 2.0 materials that come from gathering nodes. All eight UI languages. */
export const equipmentV2MaterialNames={
  "EQ2_GLASSBOUND_DUST": withIndonesian({
    "en": "Glassbound Dust",
    "de": "Glasgebundener Staub",
    "es": "Polvo vítreo",
    "nl": "Glasgebonden stof",
    "it": "Polvere vitrea",
    "fr": "Poussière vitrifiée",
    "ru": "Стеклянная пыль",
    "tr": "Cam Tozu",pt:'Pó de vidro'
  }),
  "EQ2_FROSTSALT": withIndonesian({
    "en": "Frostsalt",
    "de": "Frostsalz",
    "es": "Sal de escarcha",
    "nl": "Vorstzout",
    "it": "Sale di brina",
    "fr": "Sel de givre",
    "ru": "Морозная соль",
    "tr": "Ayaz Tuzu",pt:'Sal de geada'
  }),
  "EQ2_THORN_FIBRE": withIndonesian({
    "en": "Thorn Fibre",
    "de": "Dornfaser",
    "es": "Fibra de espino",
    "nl": "Doornvezel",
    "it": "Fibra di spina",
    "fr": "Fibre d'épine",
    "ru": "Шиповое волокно",
    "tr": "Diken Lifi",pt:'Fibra de espinho'
  }),
  "EQ2_DUNE_FIBRE": withIndonesian({
    "en": "Dune Fibre",
    "de": "Dünenfaser",
    "es": "Fibra de duna",
    "nl": "Duinvezel",
    "it": "Fibra di duna",
    "fr": "Fibre de dune",
    "ru": "Дюнное волокно",
    "tr": "Kumul Lifi",pt:'Fibra das dunas'
  }),
  "EQ2_SOUL_FIBRE": withIndonesian({
    "en": "Soul Fibre",
    "de": "Seelenfaser",
    "es": "Fibra de alma",
    "nl": "Zielvezel",
    "it": "Fibra d'anima",
    "fr": "Fibre d'âme",
    "ru": "Волокно души",
    "tr": "Ruh Lifi",pt:'Fibra de alma'
  }),
  "EQ2_FROSTFLAX": withIndonesian({
    "en": "Frostflax",
    "de": "Frostflachs",
    "es": "Lino de escarcha",
    "nl": "Vorstvlas",
    "it": "Lino di brina",
    "fr": "Lin de givre",
    "ru": "Морозный лён",
    "tr": "Ayaz Keteni",pt:'Linho de geada'
  })
} as const satisfies Record<string,Record<Language,string>>;
