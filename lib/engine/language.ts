export type InstructionsLanguage = {
  numbersInWords: (said: string) => number[];
  daysNamed: (said: string) => number[];
  percent: string;
  nameWords: (name: string) => string[];
  sentenceBreak: RegExp;
  listMark: RegExp;
};

const NUMBER_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];
const DAY_NAMES = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

const DAY_SHORT = ['mon', 'tues?', 'wed', 'thu(?:r|rs)?', 'fri', 'sat', 'sun'];

export const ENGLISH: InstructionsLanguage = {
  numbersInWords: (said) =>
    NUMBER_WORDS.flatMap((word, n) =>
      new RegExp(`\\b${word}\\b`).test(said) ? [n] : [],
    ),
  daysNamed: (said) =>
    DAY_NAMES.flatMap((day, i) =>
      new RegExp(`\\b(?:${day}|${DAY_SHORT[i]})s?\\b`).test(said)
        ? [i + 1]
        : [],
    ),
  percent: '%|per ?cent',
  nameWords: (name) =>
    name
      .toLowerCase()
      .split(/[^\p{L}\p{M}]+/u)
      .filter((w) => [...w].length >= 3)
      .map((w) => w.replace(/(es|s)$/, '')),
  sentenceBreak: /(?<=[.!?])\s+/,
  listMark: /^\s*(?:\d+[.)]|[-*•])\s+/,
};
