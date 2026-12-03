// src/components/alerts/AboutYouOnboarding.tsx
import React, { useState } from 'react';
import { Modal, View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PlaceAlertProfile } from '../../types/alerts';
import { ONBOARDING_COPY, PROFILE_EDITOR_COPY } from '../../config/alertCopy';
import { ALERT_UI } from '../../config/alertUiConfig';
import { useNotificationSettings } from '../../hooks/useNotificationSettings';
import { withPerson, withoutReview } from '../../utils/alertProfile';
import AlertPersonQuestions from './AlertPersonQuestions';
import KeptLevelsNote from './KeptLevelsNote';
import InfoNote from '../addPlace/InfoNote';

// Asked once, on first launch: who the phone's owner is decides when alerts
// for their own location arrive, and it rarely changes — so it is a
// one-time set of questions here rather than an always-open form in the
// Alerts tab. Only the two About you questions are asked; hazards and
// Advanced levels keep their defaults and live behind Alerts → About you.
// Shown once more, as "Please check your details", to someone whose
// earlier answers were converted (needsReview) — with the choice to keep
// any earlier, more careful alert levels (KeptLevelsNote) — and to anyone
// who finished it before the age range was required without giving one.
const AboutYouOnboarding = () => {
  const { settings, loading, update } = useNotificationSettings();
  const profile = settings.currentLocationProfile;
  // Local until Continue, so nothing is saved half-answered.
  const [draft, setDraft] = useState<PlaceAlertProfile | null>(null);
  // Answered before an age range was required, without one (e.g. a birth
  // year left blank): asked once more, as a check, until a range is picked.
  const missingAge = settings.aboutYouConfirmed && profile.ageBand === null;
  const review = profile.needsReview === true || missingAge;
  const visible = !loading && (!settings.aboutYouConfirmed || review);
  const current = draft ?? profile;
  // The age range is required — there is no skip answer, and advice and
  // alert levels depend on it. Asthma always has an answer ("No" first).
  const canContinue = current.ageBand !== null;

  const confirm = () =>
    update({
      currentLocationProfile: withoutReview(current),
      aboutYouConfirmed: true,
    });

  return (
    // No onRequestClose dismissal: Android back must not skip the
    // questions; Continue works once an age range is picked.
    <Modal visible={visible} animationType="fade" onRequestClose={() => {}} statusBarTranslucent>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.eyebrow}>
            {review ? ONBOARDING_COPY.reviewEyebrow : ONBOARDING_COPY.eyebrow}
          </Text>
          <Text style={styles.title}>
            {review ? ONBOARDING_COPY.reviewTitle : ONBOARDING_COPY.title}
          </Text>
          <Text style={styles.intro}>
            {review ? ONBOARDING_COPY.reviewIntro : ONBOARDING_COPY.intro}
          </Text>

          <View style={styles.questions}>
            <AlertPersonQuestions
              voice="self"
              person={current}
              onChange={person => setDraft(withPerson(current, person))}
            />
            {review && <KeptLevelsNote profile={current} onChange={setDraft} />}
          </View>

          <InfoNote>{PROFILE_EDITOR_COPY.privacyNote}</InfoNote>
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.continueButton, !canContinue && styles.continueButtonDisabled]}
            onPress={confirm}
            disabled={!canContinue}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canContinue }}
            accessibilityHint={canContinue ? undefined : ONBOARDING_COPY.ageRequired}
          >
            <Text style={styles.continueText}>
              {review ? ONBOARDING_COPY.reviewContinue : ONBOARDING_COPY.continue}
            </Text>
          </TouchableOpacity>
          <Text style={styles.laterHint}>
            {canContinue ? ONBOARDING_COPY.laterHint : ONBOARDING_COPY.ageRequired}
          </Text>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },
  content: { paddingHorizontal: 24, paddingTop: 32, paddingBottom: 16 },
  eyebrow: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    color: ALERT_UI.accentColor,
  },
  title: { fontSize: 28, fontWeight: '800', color: '#222', marginTop: 6 },
  intro: { fontSize: 15, lineHeight: 22, color: '#555', marginTop: 10 },
  questions: { marginTop: 16 },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ALERT_UI.optionBorderColor,
  },
  continueButton: {
    backgroundColor: ALERT_UI.accentColor,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  continueButtonDisabled: { backgroundColor: ALERT_UI.disabledButtonColor },
  continueText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  laterHint: {
    fontSize: 12,
    color: ALERT_UI.mutedTextColor,
    textAlign: 'center',
    marginTop: 10,
  },
});

export default AboutYouOnboarding;
