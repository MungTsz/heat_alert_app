// src/components/ExposurePersonSheet.tsx
import React, { useEffect, useState } from 'react';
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
import { X } from 'lucide-react-native';
import AlertPersonQuestions from './alerts/AlertPersonQuestions';
import { DEFAULT_ALERT_PERSON } from '../config/alertConfig';
import { EXPOSURE_OUTLOOK_UI } from '../config/exposureOutlookConfig';
import { EXPOSURE_PEOPLE_CONFIG, EXPOSURE_PERSON_SHEET_COPY } from '../config/exposureScreenConfig';
import { AlertPerson } from '../types/alerts';
import { ExposurePerson } from '../types/exposure';
import {
  createExposurePerson,
  deleteExposurePerson,
  updateExposurePerson,
} from '../services/exposurePeopleService';

type Props = {
  visible: boolean;
  // null = adding someone new.
  editing: ExposurePerson | null;
  onClose: () => void;
  // The person as saved (new or changed).
  onSaved?: (person: ExposurePerson) => void;
  onRemoved?: (id: string) => void;
};

// A family member's name, age range and asthma — what their Tomorrow card
// needs to warn at the right level and word its reminders. The same two
// questions as About you (AlertPersonQuestions), asked about them, and the
// same rule: an age range must be picked. Removing them sits quietly at the
// bottom — it isn't what this sheet is for. A Modal with onRequestClose, so
// Android's back closes it first.
const ExposurePersonSheet: React.FC<Props> = ({ visible, editing, onClose, onSaved, onRemoved }) => {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [person, setPerson] = useState<AlertPerson>(DEFAULT_ALERT_PERSON);
  const [saving, setSaving] = useState(false);

  // Each opening starts from the person being edited (or blank).
  useEffect(() => {
    if (!visible) return;
    setName(editing?.name ?? '');
    setPerson(editing?.person ?? DEFAULT_ALERT_PERSON);
  }, [visible, editing]);

  const canSave = name.trim().length > 0 && person.ageBand !== null && !saving;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      if (editing) {
        await updateExposurePerson(editing.id, { name, person });
        onSaved?.({ ...editing, name: name.trim(), person });
      } else {
        onSaved?.(await createExposurePerson(name, person));
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!editing) return;
    Alert.alert(
      EXPOSURE_PERSON_SHEET_COPY.removeTitle(editing.name),
      EXPOSURE_PERSON_SHEET_COPY.removeBody(editing.name),
      [
        { text: EXPOSURE_PERSON_SHEET_COPY.cancel, style: 'cancel' },
        {
          text: EXPOSURE_PERSON_SHEET_COPY.removeConfirm,
          style: 'destructive',
          onPress: async () => {
            await deleteExposurePerson(editing.id);
            onRemoved?.(editing.id);
            onClose();
          },
        },
      ],
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {editing ? EXPOSURE_PERSON_SHEET_COPY.editTitle(editing.name) : EXPOSURE_PERSON_SHEET_COPY.newTitle}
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
          <Text style={styles.label}>{EXPOSURE_PERSON_SHEET_COPY.nameLabel}</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder={EXPOSURE_PERSON_SHEET_COPY.namePlaceholder}
            placeholderTextColor="#8E8E93"
            maxLength={EXPOSURE_PEOPLE_CONFIG.maxNameLength}
            autoFocus={!editing}
            accessibilityLabel={EXPOSURE_PERSON_SHEET_COPY.nameLabel}
          />

          <AlertPersonQuestions person={person} onChange={setPerson} voice="family" showAlertLevels={false} />

          <TouchableOpacity
            style={[styles.saveButton, !canSave && styles.disabled]}
            onPress={save}
            disabled={!canSave}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSave }}
          >
            <Text style={styles.saveText}>{EXPOSURE_PERSON_SHEET_COPY.save}</Text>
          </TouchableOpacity>

          {editing && (
            <TouchableOpacity style={styles.removeButton} onPress={remove} accessibilityRole="button">
              <Text style={styles.removeText}>{EXPOSURE_PERSON_SHEET_COPY.remove(editing.name)}</Text>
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
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    fontSize: 15,
    color: '#1C1C1E',
    marginBottom: 12,
  },
  saveButton: {
    minHeight: 48,
    marginTop: 24,
    borderRadius: 12,
    backgroundColor: EXPOSURE_OUTLOOK_UI.accentColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.5 },
  saveText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  removeButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  removeText: { fontSize: 14, fontWeight: '600', color: '#8E8E93' },
});

export default ExposurePersonSheet;
