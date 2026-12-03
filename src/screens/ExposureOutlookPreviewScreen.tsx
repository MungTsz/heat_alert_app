// src/screens/ExposureOutlookPreviewScreen.tsx
import React from 'react';
import { Modal, View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import ExposureTomorrowCard from '../components/ExposureTomorrowCard';
import { EXPOSURE_OUTLOOK_PREVIEW_COPY } from '../config/alertCopy';
import { EXPOSURE_OUTLOOK_SAMPLES } from '../utils/exposureOutlookSamples';
import { summarizePerson } from '../utils/alertProfile';

type Props = { visible: boolean; onClose: () => void };

// DEVELOPMENT BUILDS ONLY (opened from App settings' testing section).
// The real "Tomorrow" card in every state and level, for each kind of
// person, from SAMPLE outlooks (utils/exposureOutlookSamples) — clearly
// marked, and never shown on the Exposure tab. Rows open their sheet as on
// the tab.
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
      <Text style={styles.banner}>{EXPOSURE_OUTLOOK_PREVIEW_COPY.banner}</Text>

      <ScrollView contentContainerStyle={styles.list}>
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
    marginHorizontal: 20,
    marginBottom: 8,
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
  note: { fontSize: 12, lineHeight: 17, color: '#636366' },
});

export default ExposureOutlookPreviewScreen;
