// src/components/ExposurePersonSheet.tsx
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronRight, X } from 'lucide-react-native';
import AlertPersonQuestions from './alerts/AlertPersonQuestions';
import SettingsToggleRow from './SettingsToggleRow';
import { EXPOSURE_WARNING_COPY } from '../config/alertCopy';
import { useNotificationSettings } from '../hooks/useNotificationSettings';
import { ensureNotificationSetup } from '../services/notificationService';
import { DEFAULT_ALERT_PERSON } from '../config/alertConfig';
import { EXPOSURE_OUTLOOK_UI } from '../config/exposureOutlookConfig';
import { EXPOSURE_PEOPLE_CONFIG, EXPOSURE_PERSON_SHEET_COPY } from '../config/exposureScreenConfig';
import { AlertPerson } from '../types/alerts';
import { ExposurePerson } from '../types/exposure';
import {
  createExposurePerson,
  deleteExposurePerson,
  forgetImportLabel,
  getImportLabels,
  setExposurePersonWarnings,
  updateExposurePerson,
} from '../services/exposurePeopleService';
import { openTab } from '../services/navigationBus';
import { summarizePerson } from '../utils/alertProfile';
import { DEFAULT_PID } from '../utils/exposurePid';

// Which profile the sheet is for. The owner's age and asthma are About you
// (asked once, used everywhere), so their sheet only links there.
export type ExposurePersonSheetMode =
  | { kind: 'new' }
  | { kind: 'family'; person: ExposurePerson }
  | { kind: 'owner'; person: AlertPerson };

type Props = {
  // null = closed.
  mode: ExposurePersonSheetMode | null;
  onClose: () => void;
  onSaved?: (person: ExposurePerson) => void;
  onDeleted?: (id: string) => void;
};

const DANGER = '#D9534F';

// A person's profile on the Exposure tab: a family member's name, age range
// and asthma (what their Tomorrow card warns and words by — the same two
// questions as About you, and an age range must be picked), the labels
// their imports were given (each can be deleted), and deleting the profile.
// A Modal with onRequestClose, so Android's back closes it first.
const ExposurePersonSheet: React.FC<Props> = ({ mode, onClose, onSaved, onDeleted }) => {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [person, setPerson] = useState<AlertPerson>(DEFAULT_ALERT_PERSON);
  const [labels, setLabels] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  // This person's own switch within the exposure warnings: the owner's in
  // settings, a family member's on their profile (absent = on).
  const { settings, update } = useNotificationSettings();
  const [familyWarnings, setFamilyWarnings] = useState(true);

  const pid = mode?.kind === 'family' ? mode.person.id : mode?.kind === 'owner' ? DEFAULT_PID : null;

  // Each opening starts from the profile being edited (or blank).
  useEffect(() => {
    if (!mode) return;
    setName(mode.kind === 'family' ? mode.person.name : '');
    setPerson(mode.kind === 'family' ? mode.person.person ?? DEFAULT_ALERT_PERSON : DEFAULT_ALERT_PERSON);
    setFamilyWarnings(mode.kind === 'family' ? mode.person.warnings !== false : true);
  }, [mode]);

  const loadLabels = useCallback(async () => {
    setLabels(pid ? await getImportLabels(pid) : []);
  }, [pid]);
  useEffect(() => {
    loadLabels();
  }, [loadLabels]);

  if (!mode) return null;

  const isOwner = mode.kind === 'owner';
  const canSave = isOwner || (name.trim().length > 0 && person.ageBand !== null && !saving);
  const title =
    mode.kind === 'new'
      ? EXPOSURE_PERSON_SHEET_COPY.newTitle
      : mode.kind === 'owner'
        ? EXPOSURE_PERSON_SHEET_COPY.ownerTitle
        : EXPOSURE_PERSON_SHEET_COPY.editTitle(mode.person.name);

  const save = async () => {
    if (!canSave) return;
    if (mode.kind === 'owner') {
      onClose();
      return;
    }
    setSaving(true);
    try {
      if (mode.kind === 'family') {
        await updateExposurePerson(mode.person.id, { name, person });
        onSaved?.({ ...mode.person, name: name.trim(), person });
      } else {
        onSaved?.(await createExposurePerson(name, person));
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const warningsOn = mode.kind === 'owner' ? settings.exposureWarningsForMe : familyWarnings;
  const setWarnings = async (on: boolean) => {
    if (mode.kind === 'owner') {
      await update({ exposureWarningsForMe: on });
    } else if (mode.kind === 'family') {
      setFamilyWarnings(on);
      await setExposurePersonWarnings(mode.person.id, on);
    }
  };
  // The warnings as a whole need the user's agreement first (and the
  // phone's notification permission).
  const turnOnAll = async () => {
    await ensureNotificationSetup().catch(() => {});
    await update({ exposureWarnings: true, exposureWarningsAsked: true });
  };

  const deleteLabel = async (label: string) => {
    if (!pid) return;
    await forgetImportLabel(pid, label);
    loadLabels();
  };

  const deleteProfile = () => {
    if (mode.kind !== 'family') return;
    const target = mode.person;
    Alert.alert(
      EXPOSURE_PERSON_SHEET_COPY.deleteTitle(target.name),
      EXPOSURE_PERSON_SHEET_COPY.deleteBody(target.name),
      [
        { text: EXPOSURE_PERSON_SHEET_COPY.cancel, style: 'cancel' },
        {
          text: EXPOSURE_PERSON_SHEET_COPY.deleteConfirm,
          style: 'destructive',
          onPress: async () => {
            await deleteExposurePerson(target.id);
            onDeleted?.(target.id);
            onClose();
          },
        },
      ],
    );
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          <TouchableOpacity
            onPress={onClose}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={EXPOSURE_PERSON_SHEET_COPY.cancel}
          >
            <X size={22} color="#333" />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: 40 + insets.bottom }]}
          keyboardShouldPersistTaps="handled"
        >
          {mode.kind === 'owner' ? (
            <TouchableOpacity
              style={styles.linkRow}
              onPress={() => {
                onClose();
                openTab('Alerts');
              }}
              accessibilityRole="button"
            >
              <View style={styles.linkText}>
                <Text style={styles.linkTitle}>{EXPOSURE_PERSON_SHEET_COPY.ownerDetails}</Text>
                <Text style={styles.linkValue}>{summarizePerson(mode.person)}</Text>
              </View>
              <Text style={styles.linkAction}>{EXPOSURE_PERSON_SHEET_COPY.ownerDetailsChange}</Text>
              <ChevronRight size={18} color="#BBB" />
            </TouchableOpacity>
          ) : (
            <>
              <Text style={styles.label}>{EXPOSURE_PERSON_SHEET_COPY.nameLabel}</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder={EXPOSURE_PERSON_SHEET_COPY.namePlaceholder}
                placeholderTextColor="#8E8E93"
                maxLength={EXPOSURE_PEOPLE_CONFIG.maxNameLength}
                autoFocus={mode.kind === 'new'}
                accessibilityLabel={EXPOSURE_PERSON_SHEET_COPY.nameLabel}
              />
              <AlertPersonQuestions person={person} onChange={setPerson} voice="family" showAlertLevels={false} />
            </>
          )}

          {mode.kind !== 'new' && (
            <View style={[styles.section, styles.switchCard]}>
              {settings.exposureWarnings ? (
                <SettingsToggleRow
                  label={EXPOSURE_WARNING_COPY.personSwitchLabel(
                    mode.kind === 'family' ? mode.person.name : null,
                  )}
                  description={EXPOSURE_WARNING_COPY.personSwitchDescription}
                  value={warningsOn}
                  onValueChange={setWarnings}
                />
              ) : (
                <View style={styles.allOff}>
                  <Text style={styles.muted}>{EXPOSURE_WARNING_COPY.allOff}</Text>
                  <TouchableOpacity onPress={turnOnAll} hitSlop={10} accessibilityRole="button">
                    <Text style={styles.linkAction}>{EXPOSURE_WARNING_COPY.allOffAction}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          {mode.kind !== 'new' && (
            <>
              <Text style={[styles.label, styles.section]}>{EXPOSURE_PERSON_SHEET_COPY.labelsTitle}</Text>
              {labels.length === 0 ? (
                <Text style={styles.muted}>{EXPOSURE_PERSON_SHEET_COPY.labelsEmpty}</Text>
              ) : (
                <View style={styles.chips}>
                  {labels.map(label => (
                    <View key={label} style={styles.chip}>
                      <Text style={styles.chipText} numberOfLines={1}>
                        {label}
                      </Text>
                      <TouchableOpacity
                        onPress={() => deleteLabel(label)}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={EXPOSURE_PERSON_SHEET_COPY.deleteLabelA11y(label)}
                      >
                        <X size={14} color="#636366" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </>
          )}

          <TouchableOpacity
            style={[styles.saveButton, !canSave && styles.disabled]}
            onPress={save}
            disabled={!canSave}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSave }}
          >
            <Text style={styles.saveText}>
              {isOwner ? EXPOSURE_PERSON_SHEET_COPY.done : EXPOSURE_PERSON_SHEET_COPY.save}
            </Text>
          </TouchableOpacity>

          {mode.kind === 'family' && (
            <TouchableOpacity style={styles.deleteButton} onPress={deleteProfile} accessibilityRole="button">
              <Text style={styles.deleteText}>{EXPOSURE_PERSON_SHEET_COPY.deleteProfile(mode.person.name)}</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F5F5' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 12,
  },
  headerTitle: { flexShrink: 1, fontSize: 18, fontWeight: '700', color: '#1C1C1E' },
  content: { paddingHorizontal: 20 },
  label: { fontSize: 16, fontWeight: '700', color: '#222', marginBottom: 8 },
  section: { marginTop: 24 },
  switchCard: { backgroundColor: '#FFFFFF', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 4 },
  allOff: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  muted: { fontSize: 13, color: '#8E8E93' },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    fontSize: 15,
    color: '#1C1C1E',
    marginBottom: 12,
  },
  linkRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  linkText: { flex: 1 },
  linkTitle: { fontSize: 15, fontWeight: '600', color: '#1C1C1E' },
  linkValue: { fontSize: 13, color: '#636366', marginTop: 2 },
  linkAction: { fontSize: 13, fontWeight: '600', color: EXPOSURE_OUTLOOK_UI.accentColor },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    maxWidth: 220,
  },
  chipText: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: '#1C1C1E' },
  saveButton: {
    minHeight: 48,
    marginTop: 28,
    borderRadius: 12,
    backgroundColor: EXPOSURE_OUTLOOK_UI.accentColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.5 },
  saveText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  deleteButton: {
    minHeight: 48,
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: DANGER,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: { fontSize: 15, fontWeight: '600', color: DANGER },
});

export default ExposurePersonSheet;
