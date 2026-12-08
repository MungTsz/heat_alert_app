// src/components/ExposurePersonDays.tsx
import React, { MutableRefObject, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { ExposureReport } from '../types/exposure';
import { EXPOSURE_OUTLOOK_UI } from '../config/exposureOutlookConfig';
import { EXPOSURE_SCREEN_COPY } from '../config/exposureScreenConfig';
import { useExposureHistory } from '../hooks/useExposureHistory';
import { useExposureWeekSelection } from '../hooks/useExposureWeekSelection';
import { useImportJobStatus } from '../hooks/useImportJobStatus';
import { formatHkDateLabel, toHkDateKey } from '../utils/hkDate';
import ExposureDateScopedView from './ExposureDateScopedView';

type Props = {
  pid: string;
  name: string;
  // The phone's owner: their days come from tracking (plus any imports),
  // so with nothing yet there is no "import" prompt — the tab's own
  // tracking card says what to do.
  isOwner: boolean;
  // The owner's tracking switch (ignored for family).
  trackingOn?: boolean;
  // Only the owner has a live "today" from tracking; null for family.
  todayReport: ExposureReport | null;
  todayLoading?: boolean;
  // After a day is deleted — the owner's live "today" re-polls at once.
  onDayDeleted?: () => void;
  // Lets the tab's pull-to-refresh reload these days too.
  refreshRef: MutableRefObject<(() => Promise<void>) | null>;
};

// One person's MY DAY, right on the tab: the week bar, then the selected
// day (the latest by default) with its map and hourly bar. Every source of
// the person's days is one set — whatever an import came from. Mounted
// per person (keyed by pid), so switching people never shows the previous
// person's days for a moment.
const ExposurePersonDays: React.FC<Props> = ({
  pid,
  name,
  isOwner,
  trackingOn = false,
  todayReport,
  todayLoading = false,
  onDayDeleted,
  refreshRef,
}) => {
  const todayKey = useMemo(() => toHkDateKey(), []);
  const { history, loading, refresh, deleteDay } = useExposureHistory(pid);
  const [deletingDay, setDeletingDay] = useState(false);
  // An import still running for this person: say so instead of "no days",
  // and reload the days the moment it finishes.
  const { status: jobStatus } = useImportJobStatus(pid, refresh);
  const { weekStart, selectedDate, toggleDay, changeWeek, pickDate } = useExposureWeekSelection(
    history,
    todayKey,
    !!todayReport,
  );

  // Any day with data can be deleted, after one confirm. Not while an
  // import is running for this person: the backend refuses (409), since
  // the import's rows would land after the delete.
  const confirmDeleteDay = (date: string) => {
    const day = formatHkDateLabel(date, todayKey);
    const whose = isOwner ? EXPOSURE_SCREEN_COPY.yourDays : EXPOSURE_SCREEN_COPY.personDays(name);
    Alert.alert(EXPOSURE_SCREEN_COPY.deleteDayTitle(day), EXPOSURE_SCREEN_COPY.deleteDayBody(day, whose), [
      { text: EXPOSURE_SCREEN_COPY.cancel, style: 'cancel' },
      {
        text: EXPOSURE_SCREEN_COPY.deleteDayConfirm,
        style: 'destructive',
        onPress: async () => {
          setDeletingDay(true);
          try {
            await deleteDay(date);
            onDayDeleted?.();
          } catch (error) {
            Alert.alert(
              EXPOSURE_SCREEN_COPY.deleteDayFailed,
              error instanceof Error ? error.message : EXPOSURE_SCREEN_COPY.tryAgain,
            );
          } finally {
            setDeletingDay(false);
          }
        },
      },
    ]);
  };

  useEffect(() => {
    refreshRef.current = refresh;
    return () => {
      if (refreshRef.current === refresh) refreshRef.current = null;
    };
  }, [refresh, refreshRef]);

  // A family member's days only arrive by import — before the first one
  // there is nothing to chart. The owner with tracking on keeps the chart
  // (today is still being calculated); with tracking off the tab's
  // tracking card stands alone.
  if (isOwner && !trackingOn && history.length === 0 && !loading && !jobStatus) {
    return null;
  }
  if (!isOwner && history.length === 0) {
    return (
      <View style={styles.emptyCard}>
        {loading ? (
          <ActivityIndicator color={EXPOSURE_OUTLOOK_UI.accentColor} />
        ) : (
          <Text style={styles.emptyText}>
            {jobStatus ? EXPOSURE_SCREEN_COPY.importing : EXPOSURE_SCREEN_COPY.familyNoDays(name)}
          </Text>
        )}
      </View>
    );
  }

  return (
    <ExposureDateScopedView
      history={history}
      weekStart={weekStart}
      selectedDate={selectedDate}
      onSelectDay={toggleDay}
      onWeekChange={changeWeek}
      onPickDate={pickDate}
      todayKey={todayKey}
      todayReport={todayReport}
      todayLoading={todayLoading}
      formatDateLabel={date => formatHkDateLabel(date, todayKey)}
      variant="compact"
      importingHint={jobStatus ? EXPOSURE_SCREEN_COPY.importing : undefined}
      onDeleteDay={confirmDeleteDay}
      deletingDay={deletingDay}
      deleteDisabled={!!jobStatus}
    />
  );
};

const styles = StyleSheet.create({
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 20,
  },
  emptyText: { fontSize: 13, color: '#8E8E93', textAlign: 'center' },
});

export default ExposurePersonDays;
