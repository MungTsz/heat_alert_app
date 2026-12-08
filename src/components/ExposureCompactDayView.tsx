// src/components/ExposureCompactDayView.tsx
import React from 'react';
import { ActivityIndicator, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { ExposureReport } from '../types/exposure';
import { EXPOSURE_SCREEN_COPY } from '../config/exposureScreenConfig';
import { EXPOSURE_WARNING_COPY } from '../config/alertCopy';
import { dayExposureOf, exposureLevelOf } from '../utils/exposureLevel';
import ExposureTrajectoryMap from './ExposureTrajectoryMap';
import ExposureTrendChart from './ExposureTrendChart';

type Props = {
  report: ExposureReport;
  // Replaces the single-day hourly chart (e.g. with the swipeable day pager).
  hourlyChart?: React.ReactNode;
  // The day's name ("Today", "3 Dec"), shown with its total above the map.
  title?: string;
  // Deletes this day (the bin beside the total); hidden when not given.
  onDelete?: () => void;
  // A delete in progress (spinner), or one not allowed right now (an
  // import still running for this person).
  deleting?: boolean;
  deleteDisabled?: boolean;
};

// A single day's map + hourly chart with no summary stats card or
// per-location segment list — the Exposure tab's day under the week bar:
// the pictures say where and when, so no list of times repeats them in
// words (a stay or a trip opens its own sheet from the map).
const ExposureCompactDayView: React.FC<Props> = ({
  report,
  hourlyChart,
  title,
  onDelete,
  deleting = false,
  deleteDisabled = false,
}) => {
  // The day's level on the AQHI steps (average %AR per hour so far).
  const perHour = dayExposureOf('', report).percentArPerHour;
  const level = perHour !== null ? exposureLevelOf(perHour) : null;
  return report.segments.length === 0 ? (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyText}>No segments long enough to calculate exposure.</Text>
    </View>
  ) : (
    <View>
      {title !== undefined && (
        <View style={styles.dayHeader}>
          <Text style={styles.dayTitle}>{title}</Text>
          {level && (
            <View
              style={styles.level}
              accessible
              accessibilityLabel={EXPOSURE_WARNING_COPY.dayLevelA11y(level.level, level.aqhiLabel)}
            >
              <View style={[styles.levelDot, { backgroundColor: level.color }]} />
              <Text style={styles.levelText}>{level.level}</Text>
            </View>
          )}
          <Text style={styles.dayTotal}>{EXPOSURE_SCREEN_COPY.dayTotal(report.totalExposure)}</Text>
          {onDelete && (
            <TouchableOpacity
              style={[styles.deleteButton, deleteDisabled && styles.disabled]}
              onPress={onDelete}
              disabled={deleting || deleteDisabled}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={EXPOSURE_SCREEN_COPY.deleteDayA11y(title)}
              accessibilityState={{ disabled: deleting || deleteDisabled, busy: deleting }}
            >
              {deleting ? <ActivityIndicator size="small" color="#8E8E93" /> : <Trash2 size={18} color="#8E8E93" />}
            </TouchableOpacity>
          )}
        </View>
      )}
      <ExposureTrajectoryMap segments={report.segments} />
      <View style={styles.chartCard}>
        {hourlyChart ?? <ExposureTrendChart segments={report.segments} title="Hourly Exposure" />}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  dayTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: '#1C1C1E' },
  level: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  levelDot: { width: 10, height: 10, borderRadius: 5 },
  levelText: { fontSize: 13, fontWeight: '700', color: '#3A3A3C' },
  deleteButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  dayTotal: { fontSize: 18, fontWeight: '800', color: '#1C1C1E' },
  chartCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16 },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  emptyText: { color: '#8E8E93', fontSize: 13, textAlign: 'center' },
});

export default ExposureCompactDayView;
