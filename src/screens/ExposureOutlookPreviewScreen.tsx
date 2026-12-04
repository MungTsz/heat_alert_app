// src/screens/ExposureOutlookPreviewScreen.tsx
import React, { useMemo, useState } from 'react';
import { Modal, View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import ExposureTomorrowCard from '../components/ExposureTomorrowCard';
import { EXPOSURE_OUTLOOK_PREVIEW_COPY } from '../config/alertCopy';
import { EXPOSURE_OUTLOOK_CONFIG, EXPOSURE_OUTLOOK_UI } from '../config/exposureOutlookConfig';
import { useExposureOutlook } from '../hooks/useExposureOutlook';
import { useNotificationSettings } from '../hooks/useNotificationSettings';
import { ExposureOutlookState } from '../types/exposureOutlook';
import { EXPOSURE_OUTLOOK_SAMPLES } from '../utils/exposureOutlookSamples';
import { personOf, summarizePerson } from '../utils/alertProfile';
import { DEFAULT_PID } from '../utils/exposurePid';
import { addHkDays, toHkDateKey } from '../utils/hkDate';

type Props = { visible: boolean; onClose: () => void };

const liveStatusText = (state: ExposureOutlookState): string => {
  if (state.phase === 'loading') return EXPOSURE_OUTLOOK_PREVIEW_COPY.liveLoading;
  if (state.phase === 'unavailable') return EXPOSURE_OUTLOOK_PREVIEW_COPY.liveUnavailable;
  const { outlook } = state;
  return EXPOSURE_OUTLOOK_PREVIEW_COPY.liveStatus(outlook.status, outlook.items.length, outlook.asOf);
};

// The real hook and card against the real backend, for any pid — so data
// uploaded under another pid (the backend's "synthetic" days, an imported
// device) can be checked at once, without touching what the Exposure tab
// asks for. Mounted only while the preview is open (a closed Modal renders
// no children), so its polling stops with it.
const LiveOutlookCheck: React.FC = () => {
  const date = useMemo(() => addHkDays(toHkDateKey(), EXPOSURE_OUTLOOK_CONFIG.daysAhead), []);
  const [pidInput, setPidInput] = useState(DEFAULT_PID);
  const [pid, setPid] = useState(DEFAULT_PID);
  const { state, refresh } = useExposureOutlook(date, pid);
  const { settings } = useNotificationSettings();
  const owner = useMemo(() => personOf(settings.currentLocationProfile), [settings.currentLocationProfile]);

  const check = () => {
    const next = pidInput.trim() || DEFAULT_PID;
    // A new pid reloads through the hook's own effect; the same pid asks
    // again explicitly.
    if (next === pid) refresh();
    else setPid(next);
  };

  return (
    <View style={styles.item}>
      <Text style={styles.title}>{EXPOSURE_OUTLOOK_PREVIEW_COPY.liveTitle}</Text>
      <Text style={styles.note}>{EXPOSURE_OUTLOOK_PREVIEW_COPY.liveNote}</Text>
      <View style={styles.pidRow}>
        <Text style={styles.pidLabel}>{EXPOSURE_OUTLOOK_PREVIEW_COPY.pidLabel}</Text>
        <TextInput
          style={styles.pidInput}
          value={pidInput}
          onChangeText={setPidInput}
          onSubmitEditing={check}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="go"
          accessibilityLabel={EXPOSURE_OUTLOOK_PREVIEW_COPY.pidLabel}
        />
        <TouchableOpacity style={styles.checkButton} onPress={check} accessibilityRole="button">
          <Text style={styles.checkText}>{EXPOSURE_OUTLOOK_PREVIEW_COPY.check}</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.status}>{liveStatusText(state)}</Text>
      <Text style={styles.note}>{summarizePerson(owner)}</Text>
      <ExposureTomorrowCard state={state} person={owner} date={date} />
    </View>
  );
};

// DEVELOPMENT BUILDS ONLY (opened from App settings' testing section).
// A live check against the backend, then the real "Tomorrow" card in every
// state and level, for each kind of person, from SAMPLE outlooks
// (utils/exposureOutlookSamples) — clearly marked, and never shown on the
// Exposure tab. Rows open their sheet as on the tab.
const ExposureOutlookPreviewScreen: React.FC<Props> = ({ visible, onClose }) => (
  <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={onClose}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={EXPOSURE_OUTLOOK_PREVIEW_COPY.back}
        >
          <ArrowLeft size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{EXPOSURE_OUTLOOK_PREVIEW_COPY.title}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
        <LiveOutlookCheck />
        <Text style={[styles.title, styles.samplesTitle]}>{EXPOSURE_OUTLOOK_PREVIEW_COPY.samplesTitle}</Text>
        <Text style={styles.banner}>{EXPOSURE_OUTLOOK_PREVIEW_COPY.banner}</Text>
        {EXPOSURE_OUTLOOK_SAMPLES.map(s => (
          <View key={s.key} style={styles.item}>
            <Text style={styles.title}>{s.title}</Text>
            <Text style={styles.note}>
              {summarizePerson(s.person)} — {s.note}
            </Text>
            <ExposureTomorrowCard state={s.state} person={s.person} date={s.date} />
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  </Modal>
);

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F5F5F5' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 8,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 26, fontWeight: 'bold', color: '#333' },
  banner: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FFF4E5',
    color: '#7C2D12',
    fontSize: 12,
    fontWeight: '700',
  },
  list: { padding: 20, paddingBottom: 60, gap: 6 },
  item: { gap: 6 },
  title: { fontSize: 16, fontWeight: '800', color: '#1C1C1E' },
  samplesTitle: { marginTop: 18 },
  note: { fontSize: 12, lineHeight: 17, color: '#636366' },
  pidRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pidLabel: { fontSize: 13, fontWeight: '700', color: '#3A3A3C' },
  pidInput: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: EXPOSURE_OUTLOOK_UI.dividerColor,
    fontSize: 15,
    color: EXPOSURE_OUTLOOK_UI.textColor,
  },
  checkButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: EXPOSURE_OUTLOOK_UI.accentColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  status: { fontSize: 12, color: '#3A3A3C', fontFamily: 'monospace' },
});

export default ExposureOutlookPreviewScreen;
