// src/services/exposurePeopleService.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ExposurePerson } from '../types/exposure';
import { AlertPerson } from '../types/alerts';
import { EXPOSURE_PEOPLE_CONFIG } from '../config/exposureScreenConfig';
import { normalizePerson } from '../utils/alertProfile';

// The family members followed on the Exposure tab, on this phone only.
// Stored under the key the earlier "device" workspaces used, so every
// device already set up shows up as a person with the same name, pid and
// days — nothing is migrated or re-uploaded.
const PEOPLE_KEY = 'exposure_devices';
// The labels the user has given imports, per pid (the owner's too) — a
// record of their own, most recent first, offered again on the next import.
const LABELS_KEY = 'exposure_import_labels';
// Each person's cached days (exposureHistoryService's key for a pid).
const historyKeyOf = (pid: string) => `exposure_daily_history:${pid}`;

type Listener = () => void;
// Every useExposurePeople instance (the tab, the import screen) re-reads on
// a change, so someone added while importing is on the tab at once.
const listeners = new Set<Listener>();
const notify = () => listeners.forEach(listener => listener());

export const subscribeExposurePeople = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const readPeople = async (): Promise<ExposurePerson[]> => {
  try {
    const raw = await AsyncStorage.getItem(PEOPLE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (error) {
    console.log('Failed to read exposure people:', error);
    return [];
  }
};

const writePeople = async (people: ExposurePerson[]): Promise<void> => {
  await AsyncStorage.setItem(PEOPLE_KEY, JSON.stringify(people));
  notify();
};

// In the order they were added, so the chips never reshuffle. The answers
// are normalised (an earlier device has none: an adult, no asthma).
export const getExposurePeople = async (): Promise<ExposurePerson[]> =>
  (await readPeople())
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(p => ({ ...p, person: normalizePerson(p.person) }));

const cleanName = (name: string): string => name.trim().slice(0, EXPOSURE_PEOPLE_CONFIG.maxNameLength);

export const createExposurePerson = async (name: string, person: AlertPerson): Promise<ExposurePerson> => {
  const people = await readPeople();
  const created: ExposurePerson = {
    id: `person-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: cleanName(name),
    createdAt: Date.now(),
    person: normalizePerson(person),
  };
  await writePeople([...people, created]);
  return created;
};

export const updateExposurePerson = async (
  id: string,
  patch: { name: string; person: AlertPerson },
): Promise<void> => {
  const people = await readPeople();
  await writePeople(
    people.map(p =>
      p.id === id ? { ...p, name: cleanName(patch.name), person: normalizePerson(patch.person) } : p,
    ),
  );
};

// Their own switch within the exposure warnings.
export const setExposurePersonWarnings = async (id: string, warnings: boolean): Promise<void> => {
  const people = await readPeople();
  await writePeople(people.map(p => (p.id === id ? { ...p, warnings } : p)));
};

// Removes the person from this phone with their cached days and labels.
// Their rows on the backend are left alone (as deleting a device did).
export const deleteExposurePerson = async (id: string): Promise<void> => {
  const people = await readPeople();
  await AsyncStorage.removeItem(historyKeyOf(id));
  const labels = await readLabels();
  delete labels[id];
  await AsyncStorage.setItem(LABELS_KEY, JSON.stringify(labels));
  await writePeople(people.filter(p => p.id !== id));
};

const readLabels = async (): Promise<Record<string, string[]>> => {
  try {
    const raw = await AsyncStorage.getItem(LABELS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (error) {
    console.log('Failed to read import labels:', error);
    return {};
  }
};

export const getImportLabels = async (pid: string): Promise<string[]> => (await readLabels())[pid] ?? [];

// Drops a label from the pid's list (imports already done keep theirs).
export const forgetImportLabel = async (pid: string, label: string): Promise<void> => {
  const labels = await readLabels();
  labels[pid] = (labels[pid] ?? []).filter(l => l !== label);
  await AsyncStorage.setItem(LABELS_KEY, JSON.stringify(labels));
};

// Puts a label first in the pid's list (case-insensitively once), capped.
export const rememberImportLabel = async (pid: string, label: string): Promise<void> => {
  const clean = label.trim().slice(0, EXPOSURE_PEOPLE_CONFIG.maxLabelLength);
  if (!clean) return;
  const labels = await readLabels();
  const rest = (labels[pid] ?? []).filter(l => l.toLowerCase() !== clean.toLowerCase());
  labels[pid] = [clean, ...rest].slice(0, EXPOSURE_PEOPLE_CONFIG.maxLabelsPerPerson);
  await AsyncStorage.setItem(LABELS_KEY, JSON.stringify(labels));
};
