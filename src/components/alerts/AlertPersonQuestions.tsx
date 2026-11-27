// src/components/alerts/AlertPersonQuestions.tsx
import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { AlertPerson } from '../../types/alerts';
import { AGE_GROUP_CONFIG } from '../../config/alertConfig';
import {
  AGE_GROUP_COPY,
  PERSON_QUESTION_COPY,
  PROFILE_EDITOR_COPY,
} from '../../config/alertCopy';
import { ALERT_UI } from '../../config/alertUiConfig';
import { formatLevelWithRange } from '../../utils/hazardLevels';
import { personAlertLevelFor } from '../../utils/alertProfile';
import { ageGroupOf, hkYearOf, isValidBirthYear } from '../../utils/personGroup';
import SegmentedControl from '../SegmentedControl';

type Props = {
  person: AlertPerson;
  onChange: (person: AlertPerson) => void;
  // 'self' asks the phone's owner (About you); 'place' asks about the
  // person at a place, in the third person.
  voice: 'self' | 'place';
};

type YesNo = 'yes' | 'no';
const YES_NO_OPTIONS: { value: YesNo; label: string }[] = [
  { value: 'yes', label: PERSON_QUESTION_COPY.yes },
  { value: 'no', label: PERSON_QUESTION_COPY.no },
];

// A four-digit year.
const YEAR_DIGITS = 4;

// A new birth year. Giving one ends any age group assumed from an earlier
// answer; clearing it keeps the assumption until the person confirms.
const withBirthYear = (person: AlertPerson, birthYear: number | null): AlertPerson => {
  const next: AlertPerson = { birthYear, hasAsthma: person.hasAsthma };
  return birthYear === null && person.assumedAgeGroup
    ? { ...next, assumedAgeGroup: person.assumedAgeGroup }
    : next;
};

// The two About you questions — birth year and asthma — shared by
// first-launch onboarding, the About you sheet and a place's alert sheet,
// so they read the same everywhere. Only facts are asked: the app works out
// the age group itself and shows it, so a wrong year is easy to spot. Both
// can be skipped: a blank year means an adult, and "No" is preselected.
const AlertPersonQuestions = ({ person, onChange, voice }: Props) => {
  const copy = PERSON_QUESTION_COPY[voice];
  const nowMs = Date.now();
  const newest = hkYearOf(nowMs);
  const oldest = newest - AGE_GROUP_CONFIG.maxAgeYears;
  // Typed text, kept apart from the saved year so a half-typed "19" isn't
  // thrown away; only a complete, believable year reaches the answers.
  const [text, setText] = useState(person.birthYear === null ? '' : String(person.birthYear));
  const typedYear = text.length === YEAR_DIGITS ? Number(text) : null;
  const invalid = text.length > 0 && (typedYear === null || !isValidBirthYear(typedYear, nowMs));
  const ageGroup = ageGroupOf(person.birthYear, nowMs);

  const onYearText = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, YEAR_DIGITS);
    setText(digits);
    const year = digits.length === YEAR_DIGITS ? Number(digits) : null;
    const valid = year !== null && isValidBirthYear(year, nowMs) ? year : null;
    if (valid !== person.birthYear) onChange(withBirthYear(person, valid));
  };

  return (
    <View>
      <Text style={styles.question}>{copy.birthYear}</Text>
      <Text style={styles.hint}>{copy.birthYearHint}</Text>
      <TextInput
        style={[styles.yearInput, invalid && styles.yearInputInvalid]}
        value={text}
        onChangeText={onYearText}
        placeholder={PERSON_QUESTION_COPY.birthYearPlaceholder}
        placeholderTextColor={ALERT_UI.mutedTextColor}
        keyboardType="number-pad"
        maxLength={YEAR_DIGITS}
        accessibilityLabel={copy.birthYear}
        accessibilityHint={copy.birthYearHint}
      />
      {invalid ? (
        <Text style={styles.error}>{PERSON_QUESTION_COPY.invalidBirthYear(oldest, newest)}</Text>
      ) : ageGroup !== null ? (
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
      <Text style={styles.hint}>{PERSON_QUESTION_COPY.otherConditionHint}</Text>

      {/* What the answers add up to, shown as they're given — people start
          learning the levels before any alert arrives. */}
      <Text style={styles.result}>
        {PROFILE_EDITOR_COPY.levelsResult(
          formatLevelWithRange('heat', personAlertLevelFor(person, 'heat', nowMs)),
          formatLevelWithRange('aqhi', personAlertLevelFor(person, 'aqhi', nowMs)),
        )}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  question: { fontSize: 16, fontWeight: '700', color: '#222', marginTop: 12 },
  nextQuestion: { marginTop: 24 },
  hint: { fontSize: 12, lineHeight: 17, color: ALERT_UI.mutedTextColor, marginTop: 6 },
  yearInput: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: ALERT_UI.optionBorderColor,
    borderRadius: ALERT_UI.optionRadius,
    paddingVertical: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    color: '#222',
    minHeight: ALERT_UI.inputMinHeight,
  },
  yearInputInvalid: { borderColor: ALERT_UI.errorColor },
  error: { fontSize: 12, lineHeight: 17, color: ALERT_UI.errorColor, marginTop: 6 },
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
