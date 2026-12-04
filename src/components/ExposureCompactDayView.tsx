// src/components/ExposureCompactDayView.tsx
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ExposureReport } from '../types/exposure';
import { EXPOSURE_SCREEN_COPY } from '../config/exposureScreenConfig';
import ExposureTrajectoryMap from './ExposureTrajectoryMap';
import ExposureTrendChart from './ExposureTrendChart';

type Props = {
  report: ExposureReport;
  // Replaces the single-day hourly chart (e.g. with the swipeable day pager).
  hourlyChart?: React.ReactNode;
  // The day's name ("Today", "3 Dec"), shown with its total above the map.
  title?: string;
};

// A single day's map + hourly chart with no summary stats card or
// per-location segment list — the Exposure tab's day under the week bar:
// the pictures say where and when, so no list of times repeats them in
// words (a stay or a trip opens its own sheet from the map).
const ExposureCompactDayView: React.FC<Props> = ({ report, hourlyChart, title }) =>
  report.segments.length === 0 ? (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyText}>No segments long enough to calculate exposure.</Text>
    </View>
  ) : (
    <View>
      {title !== undefined && (
        <View style={styles.dayHeader}>
          <Text style={styles.dayTitle}>{title}</Text>
          <Text style={styles.dayTotal}>{EXPOSURE_SCREEN_COPY.dayTotal(report.totalExposure)}</Text>
        </View>
      )}
      <ExposureTrajectoryMap segments={report.segments} />
      <View style={styles.chartCard}>
        {hourlyChart ?? <ExposureTrendChart segments={report.segments} title="Hourly Exposure" />}
      </View>
    </View>
  );

const styles = StyleSheet.create({
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: 4,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  dayTitle: { fontSize: 16, fontWeight: '700', color: '#1C1C1E' },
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
