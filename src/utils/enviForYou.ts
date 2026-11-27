// src/utils/enviForYou.ts
import { AGE_GROUP_COPY, ENVI_FOR_YOU_COPY, PERSON_SUMMARY_COPY } from '../config/alertCopy';
import { LocationContext } from '../types/envi';
import { EnviAdviceFor } from './enviKeywords';
import { ageGroupFor } from './personGroup';

// What the personal advice is based on, in words: the card's "For you" line
// and the recommendations sheet's "Based on" — always the phone's owner:
// who they are and where they are now. Never how the index itself is
// worked out.

// "Outdoors now"; nothing when the app can't tell.
const whereLabel = (context: LocationContext): string | null =>
  context === 'unknown' ? null : ENVI_FOR_YOU_COPY.where[context];

const asthmaPart = (advice: EnviAdviceFor): string[] =>
  advice.person.hasAsthma ? [PERSON_SUMMARY_COPY.asthma] : [];

const wherePart = (advice: EnviAdviceFor): string[] => {
  const where = whereLabel(advice.context);
  return where ? [where] : [];
};

// "For you: Older adult · Asthma · Outdoors now" — what makes the advice
// differ from the general one. An adult's age group changes nothing, so it
// is named only when there is nothing else to say ("For you: Adult").
export const forYouLineFor = (advice: EnviAdviceFor, nowMs: number = Date.now()): string => {
  const ageGroup = ageGroupFor(advice.person, nowMs);
  const parts = [
    ...(ageGroup === 'adult' ? [] : [AGE_GROUP_COPY[ageGroup].label]),
    ...asthmaPart(advice),
    ...wherePart(advice),
  ];
  return ENVI_FOR_YOU_COPY.line(parts.length > 0 ? parts : [AGE_GROUP_COPY.adult.label]);
};

// "Based on: Older adult · Asthma · Outdoors now" — every answer that
// shaped the sheet's advice, the age group always included.
export const basedOnFor = (advice: EnviAdviceFor, nowMs: number = Date.now()): string =>
  ENVI_FOR_YOU_COPY.basedOn([
    AGE_GROUP_COPY[ageGroupFor(advice.person, nowMs)].label,
    ...asthmaPart(advice),
    ...wherePart(advice),
  ]);

// The sheet's "Add your age" line: only when no birth year was given (an
// age group carried from an earlier answer counts as none — it is a guess).
export const needsAgeHint = (advice: EnviAdviceFor): boolean => advice.person.birthYear === null;
