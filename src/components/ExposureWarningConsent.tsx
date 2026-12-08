// src/components/ExposureWarningConsent.tsx
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BellRing } from 'lucide-react-native';
import { EXPOSURE_WARNING_COPY } from '../config/alertCopy';
import { EXPOSURE_OUTLOOK_UI } from '../config/exposureOutlookConfig';
import { useNotificationSettings } from '../hooks/useNotificationSettings';
import { ensureNotificationSetup } from '../services/notificationService';

// Asks once, on the Exposure tab, whether to send the exposure warnings as
// notifications — nothing is sent until the user agrees (a product
// decision). "Turn on" also asks the phone for notification permission;
// either answer hides this for good (the Alerts tab keeps the switch).
const ExposureWarningConsent: React.FC = () => {
  const { settings, loading, update } = useNotificationSettings();
  if (loading || settings.exposureWarnings || settings.exposureWarningsAsked) return null;

  const turnOn = async () => {
    try {
      await ensureNotificationSetup();
    } catch (error) {
      console.log('Notification permission request failed:', error);
    }
    await update({ exposureWarnings: true, exposureWarningsAsked: true });
  };

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <BellRing size={20} color={EXPOSURE_OUTLOOK_UI.accentColor} />
        <View style={styles.text}>
          <Text style={styles.title}>{EXPOSURE_WARNING_COPY.consentTitle}</Text>
          <Text style={styles.body}>{EXPOSURE_WARNING_COPY.consentBody}</Text>
        </View>
      </View>
      <View style={styles.buttons}>
        <TouchableOpacity
          style={[styles.button, styles.secondary]}
          onPress={() => update({ exposureWarningsAsked: true })}
          accessibilityRole="button"
        >
          <Text style={styles.secondaryText}>{EXPOSURE_WARNING_COPY.consentNo}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.button, styles.primary]} onPress={turnOn} accessibilityRole="button">
          <Text style={styles.primaryText}>{EXPOSURE_WARNING_COPY.consentYes}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: EXPOSURE_OUTLOOK_UI.cardRadius,
    padding: 16,
    marginBottom: 16,
    gap: 12,
  },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontWeight: '700', color: EXPOSURE_OUTLOOK_UI.textColor },
  body: { fontSize: 13, color: EXPOSURE_OUTLOOK_UI.mutedTextColor },
  buttons: { flexDirection: 'row', gap: 10 },
  button: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: EXPOSURE_OUTLOOK_UI.accentColor },
  secondary: { backgroundColor: '#F2F2F7' },
  primaryText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  secondaryText: { fontSize: 14, fontWeight: '700', color: EXPOSURE_OUTLOOK_UI.textColor },
});

export default ExposureWarningConsent;
