// src/screens/ExposureScreen.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Footprints, Plus } from 'lucide-react-native';
import ImportTrackModal from '../components/ImportTrackModal';
import ImportProgressBanner from '../components/ImportProgressBanner';
import ExposureTomorrowCard from '../components/ExposureTomorrowCard';
import ExposurePersonChips, { ExposurePersonChip } from '../components/ExposurePersonChips';
import ExposurePersonDays from '../components/ExposurePersonDays';
import ExposurePersonSheet, { ExposurePersonSheetMode } from '../components/ExposurePersonSheet';
import ExposureOutlookWatcher, { ExposureOutlookEntry } from '../components/ExposureOutlookWatcher';
import ExposureWarningConsent from '../components/ExposureWarningConsent';
import { useTodayExposure } from '../hooks/useTodayExposure';
import { useExposureTrackingSettings } from '../hooks/useExposureTrackingSettings';
import { useExposurePeople } from '../hooks/useExposurePeople';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { useNotificationSettings } from '../hooks/useNotificationSettings';
import { DEFAULT_ALERT_PERSON } from '../config/alertConfig';
import { EXPOSURE_OUTLOOK_CONFIG } from '../config/exposureOutlookConfig';
import { EXPOSURE_SCREEN_COPY } from '../config/exposureScreenConfig';
import { ExposurePerson } from '../types/exposure';
import { AlertPerson } from '../types/alerts';
import { ExposureOutlookState, OUTLOOK_SELF, OutlookWho } from '../types/exposureOutlook';
import { personOf } from '../utils/alertProfile';
import { outlookWarningCount } from '../utils/exposureOutlookView';
import { DEFAULT_PID } from '../utils/exposurePid';
import { addHkDays, toHkDateKey } from '../utils/hkDate';

const ACCENT = '#8B5CF6';
const LOADING: ExposureOutlookState = { phase: 'loading' };

// The Exposure tab, one page per person: "You" (this phone, tracked) and
// each family member (imported days). The chips at the top switch person
// and carry tomorrow's count; the page is that person's Tomorrow card,
// then MY DAY — the week bar, the selected day, its map and hourly bar.
// Nothing about devices or data sources: a person's days are one set.
type Props = {
  // A person to show on arrival (an exposure warning was tapped), cleared
  // through onFocusHandled once shown — like Places' focusPlaceId.
  focusPersonId?: string | null;
  onFocusHandled?: () => void;
};

const ExposureScreen = ({ focusPersonId = null, onFocusHandled }: Props) => {
  const { enabled: trackingEnabled, setEnabled: setTrackingEnabled } = useExposureTrackingSettings();
  const {
    report: todayReport,
    loading: todayLoading,
    refresh: refreshToday,
  } = useTodayExposure(trackingEnabled);
  const { people } = useExposurePeople();
  const { settings: notificationSettings } = useNotificationSettings();
  const owner = useMemo(
    () => personOf(notificationSettings.currentLocationProfile),
    [notificationSettings.currentLocationProfile],
  );

  const [selectedPid, setSelectedPid] = useState(DEFAULT_PID);
  useEffect(() => {
    if (!focusPersonId) return;
    setSelectedPid(focusPersonId);
    onFocusHandled?.();
  }, [focusPersonId, onFocusHandled]);
  // A removed person falls back to "You".
  const selected: ExposurePerson | null = people.find(p => p.id === selectedPid) ?? null;
  const pid = selected?.id ?? DEFAULT_PID;
  const isYou = selected === null;
  const name = selected?.name ?? EXPOSURE_SCREEN_COPY.youName;
  const personOfPid = useCallback(
    (id: string): AlertPerson =>
      id === DEFAULT_PID ? owner : people.find(p => p.id === id)?.person ?? DEFAULT_ALERT_PERSON,
    [owner, people],
  );
  const who: OutlookWho = useMemo(
    () => (selected ? { kind: 'family', name: selected.name } : OUTLOOK_SELF),
    [selected],
  );

  // Tomorrow for everyone (each polled only while this tab is open — the
  // watchers unmount with it), so every chip can carry its count.
  const tomorrowKey = useMemo(() => addHkDays(toHkDateKey(), EXPOSURE_OUTLOOK_CONFIG.daysAhead), []);
  const [outlooks, setOutlooks] = useState<Record<string, ExposureOutlookEntry>>({});
  const outlooksRef = useRef(outlooks);
  outlooksRef.current = outlooks;
  const handleOutlook = useCallback((id: string, entry: ExposureOutlookEntry) => {
    setOutlooks(prev =>
      prev[id]?.state === entry.state && prev[id]?.refresh === entry.refresh ? prev : { ...prev, [id]: entry },
    );
  }, []);

  const chips: ExposurePersonChip[] = useMemo(
    () =>
      [{ id: DEFAULT_PID, name: EXPOSURE_SCREEN_COPY.youName }, ...people].map(p => ({
        id: p.id,
        name: p.name,
        toWatch: outlooks[p.id] ? outlookWarningCount(outlooks[p.id].state, personOfPid(p.id)) : 0,
        editable: true,
      })),
    [people, outlooks, personOfPid],
  );

  const daysRefreshRef = useRef<(() => Promise<void>) | null>(null);
  const handleRefresh = useCallback(() => {
    // Not awaited: while the backend is still computing, an outlook keeps
    // polling for up to a couple of minutes — the pull spinner shouldn't
    // wait for that; the card shows its own.
    Object.values(outlooksRef.current).forEach(entry => entry.refresh());
    return Promise.all([refreshToday(), daysRefreshRef.current?.()]).then(() => {});
  }, [refreshToday]);
  const { refreshing, onRefresh } = usePullToRefresh(handleRefresh);

  const [importOpen, setImportOpen] = useState(false);
  const [personSheet, setPersonSheet] = useState<ExposurePersonSheetMode | null>(null);
  const openProfile = (id: string) => {
    const family = people.find(p => p.id === id);
    setPersonSheet(family ? { kind: 'family', person: family } : { kind: 'owner', person: owner });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {[DEFAULT_PID, ...people.map(p => p.id)].map(id => (
        <ExposureOutlookWatcher key={id} pid={id} date={tomorrowKey} onChange={handleOutlook} />
      ))}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ACCENT} colors={[ACCENT]} />
        }
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{EXPOSURE_SCREEN_COPY.title}</Text>
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => setImportOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={EXPOSURE_SCREEN_COPY.importA11y}
          >
            <Plus size={22} color="#fff" />
          </TouchableOpacity>
        </View>

        <ExposurePersonChips
          chips={chips}
          selectedId={pid}
          onSelect={setSelectedPid}
          onEdit={openProfile}
          onAdd={() => setPersonSheet({ kind: 'new' })}
        />

        <ImportProgressBanner />
        <ExposureWarningConsent />

        <ExposureTomorrowCard
          state={outlooks[pid]?.state ?? LOADING}
          person={personOfPid(pid)}
          date={tomorrowKey}
          who={who}
        />

        <Text style={styles.sectionLabel}>{EXPOSURE_SCREEN_COPY.myDayTitle}</Text>
        {isYou && !trackingEnabled && (
          // The same switch as App settings (one hook, one stored flag), so
          // the user can start here instead of being sent elsewhere.
          <View style={styles.emptyCard}>
            <Footprints size={28} color="#8E8E93" />
            <Text style={styles.emptyText}>{EXPOSURE_SCREEN_COPY.trackingOffText}</Text>
            <TouchableOpacity
              style={styles.startButton}
              onPress={() => setTrackingEnabled(true)}
              accessibilityRole="button"
            >
              <Text style={styles.startButtonText}>{EXPOSURE_SCREEN_COPY.startTracking}</Text>
            </TouchableOpacity>
          </View>
        )}
        <ExposurePersonDays
          key={pid}
          pid={pid}
          name={name}
          person={personOfPid(pid)}
          who={who}
          isOwner={isYou}
          trackingOn={trackingEnabled}
          todayReport={isYou && trackingEnabled ? todayReport : null}
          todayLoading={isYou && trackingEnabled && todayLoading}
          onDayDeleted={isYou ? refreshToday : undefined}
          refreshRef={daysRefreshRef}
        />
      </ScrollView>

      <ImportTrackModal
        visible={importOpen}
        onClose={() => setImportOpen(false)}
        initialPid={pid}
        onImported={importedPid => {
          setSelectedPid(importedPid);
          outlooksRef.current[importedPid]?.refresh();
        }}
      />
      <ExposurePersonSheet
        mode={personSheet}
        onClose={() => setPersonSheet(null)}
        onSaved={saved => setSelectedPid(saved.id)}
        onDeleted={() => setSelectedPid(DEFAULT_PID)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F5F5F5' },
  scrollContent: { padding: 20, paddingBottom: 140 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#333',
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#8E8E93',
    letterSpacing: 0.5,
    marginBottom: 10,
    marginTop: 8,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    marginBottom: 20,
  },
  emptyText: { fontSize: 13, color: '#8E8E93', textAlign: 'center' },
  startButton: {
    backgroundColor: ACCENT,
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 20,
    marginTop: 4,
  },
  startButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});

export default ExposureScreen;
