// src/components/alerts/AlertPersonQuestions.tsx
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { AgeBand, AlertPerson } from '../../types/alerts';
import { AGE_BAND_CONFIG } from '../../config/alertConfig';
import {
  AGE_GROUP_COPY,
  PERSON_QUESTION_COPY,
  PROFILE_EDITOR_COPY,
} from '../../config/alertCopy';
import { ALERT_UI } from '../../config/alertUiConfig';
import { formatLevelWithRange } from '../../utils/hazardLevels';
import { personAlertLevelFor } from '../../utils/alertProfile';
import { ageBandLabel, ageGroupOf } from '../../utils/personGroup';
import SegmentedControl from '../SegmentedControl';
import OptionCard from './OptionCard';

type Props = {
  person: AlertPerson;
  onChange: (person: AlertPerson) => void;
  // 'self' asks the phone's owner (About you); 'place' asks about the
  // person at a place, 'family' about a family member on the Exposure tab
  // — both in the third person.
  voice: 'self' | 'place' | 'family';
  // The alert levels the answers give and the Advanced hint — only where
  // the answers set alert levels (not for a family member's exposure).
  showAlertLevels?: boolean;
};

type YesNo = 'yes' | 'no';
const YES_NO_OPTIONS: { value: YesNo; label: string }[] = [
  { value: 'yes', label: PERSON_QUESTION_COPY.yes },
  { value: 'no', label: PERSON_QUESTION_COPY.no },
];

// Every answer to the age question, youngest first — built from the config
// so a retuned range shows at once. There is no skip answer: the welcome
// form needs a range before it can be finished.
const AGE_OPTIONS: { value: AgeBand; label: string }[] = AGE_BAND_CONFIG.map(({ band }) => ({
  value: band,
  label: ageBandLabel(band),
}));

// A new age range — it ends any age group assumed from an earlier answer.
const withAgeBand = (person: AlertPerson, ageBand: AgeBand): AlertPerson => ({
  ageBand,
  hasAsthma: person.hasAsthma,
});

// The two About you questions — age range and asthma — shared by
// first-launch onboarding, the About you sheet and a place's alert sheet,
// so they read the same everywhere. Only facts are asked: the person picks
// plain ages, never a label like "older adult", and the app shows the group
// it works out, so a wrong pick is easy to spot. Nothing is preselected for
// the age (the welcome form waits for a pick); "No" is for asthma.
const AlertPersonQuestions = ({ person, onChange, voice, showAlertLevels = true }: Props) => {
  const copy = PERSON_QUESTION_COPY[voice];
  const ageGroup = ageGroupOf(person.ageBand);

  return (
    <View>
      <Text style={styles.question}>{copy.age}</Text>
      <Text style={styles.hint}>{copy.ageHint}</Text>
      <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel={copy.age}>
        {AGE_OPTIONS.map(option => (
          <OptionCard
            key={option.value}
            label={option.label}
            kind="radio"
            selected={person.ageBand === option.value}
            onPress={() => {
              if (option.value !== person.ageBand) onChange(withAgeBand(person, option.value));
            }}
          />
        ))}
      </View>
      {ageGroup !== null ? (
        <Text style={styles.result}>
          {PERSON_QUESTION_COPY.ageGroupResult(AGE_GROUP_COPY[ageGroup].label)}
        </Text>
      ) : person.assumedAgeGroup ? (
        <Text style={styles.hint}>
          {PERSON_QUESTION_COPY.assumedAgeGroup(AGE_GROUP_COPY[person.assumedAgeGroup].label)}
        </Text>
      ) : null}

      <Text style={[styles.question, styles.nextQuestion]}>{copy.asthma}</Text>
      <View style={styles.segment}>
        <SegmentedControl
          options={YES_NO_OPTIONS}
          value={person.hasAsthma ? 'yes' : 'no'}
          onChange={answer => onChange({ ...person, hasAsthma: answer === 'yes' })}
        />
      </View>
      {showAlertLevels && (
        <>
          <Text style={styles.hint}>{PERSON_QUESTION_COPY.otherConditionHint}</Text>

          {/* What the answers add up to, shown as they're given — people start
              learning the levels before any alert arrives. */}
          <Text style={styles.result}>
            {PROFILE_EDITOR_COPY.levelsResult(
              formatLevelWithRange('heat', personAlertLevelFor(person, 'heat')),
              formatLevelWithRange('aqhi', personAlertLevelFor(person, 'aqhi')),
            )}
          </Text>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  question: { fontSize: 16, fontWeight: '700', color: '#222', marginTop: 12 },
  nextQuestion: { marginTop: 24 },
  hint: { fontSize: 12, lineHeight: 17, color: ALERT_UI.mutedTextColor, marginTop: 6 },
  options: { marginTop: 10, gap: ALERT_UI.optionGap },
  segment: { marginTop: 10 },
  result: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: '#555',
    marginTop: 12,
  },
});

export default AlertPersonQuestions;
