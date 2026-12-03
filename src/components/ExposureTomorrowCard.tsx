// src/components/ExposureTomorrowCard.tsx
import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import {
  EXPOSURE_OUTLOOK_LEVEL_COLORS,
  EXPOSURE_OUTLOOK_UI,
} from '../config/exposureOutlookConfig';
import { EXPOSURE_IO_CONFIG } from '../config/exposureIoConfig';
import { EXPOSURE_IO_ICONS, EXPOSURE_KIND_ICONS } from '../config/exposureIoIconConfig';
import { AlertPerson } from '../types/alerts';
import { ExposureOutlookState } from '../types/exposureOutlook';
import { OutlookRowView, outlookCardViewFor } from '../utils/exposureOutlookView';
import ExposureOutlookRangeBar from './ExposureOutlookRangeBar';
import ExposureOutlookItemSheet from './ExposureOutlookItemSheet';

type Props = {
  state: ExposureOutlookState;
  // The phone owner's About you answers — they shift the levels here and
  // never leave the phone.
  person: AlertPerson;
  // The HK day the outlook is for (YYYY-MM-DD).
  date: string;
};

// The top of the Exposure tab: how tomorrow's expected exposure at the
// person's usual places and hours compares with their own usual. Every
// word comes from outlookCardViewFor (pure, snapshot-tested through the
// samples); this only lays it out. In-app only — nothing here sends a
// notification.
const ExposureTomorrowCard: React.FC<Props> = ({ state, person, date }) => {
  const view = useMemo(() => outlookCardViewFor(state, person, date), [state, person, date]);
  const [openRow, setOpenRow] = useState<OutlookRowView | null>(null);
  const dayType = state.phase === 'loaded' ? state.outlook.dayType : null;

  return (
    <View style={styles.card} testID="exposure-tomorrow-card">
      <Text style={styles.header} accessibilityRole="header">
        {view.header}
      </Text>

      {view.kind === 'working' && (
        <View style={styles.workingRow}>
          <ActivityIndicator color={EXPOSURE_OUTLOOK_UI.accentColor} />
          <Text style={styles.message}>{view.message}</Text>
        </View>
      )}

      {view.kind === 'message' && (
        <Text style={[styles.message, styles.messageBlock]}>{view.message}</Text>
      )}

      {view.kind === 'rows' && (
        <>
          <View style={styles.summaryRow}>
            <View
              style={[
                styles.summaryDot,
                { backgroundColor: EXPOSURE_OUTLOOK_LEVEL_COLORS[view.summaryLevel].marker },
              ]}
            />
            <Text
              style={[styles.summary, { color: EXPOSURE_OUTLOOK_LEVEL_COLORS[view.summaryLevel].text }]}
            >
              {view.summary}
            </Text>
          </View>
          <View style={styles.rows}>
            {view.rows.map(row => {
              const IoIcon = EXPOSURE_IO_ICONS[row.item.io];
              const KindIcon = EXPOSURE_KIND_ICONS[row.item.kind];
              const levelColors = EXPOSURE_OUTLOOK_LEVEL_COLORS[row.level];
              return (
                <TouchableOpacity
                  key={row.key}
                  style={styles.row}
                  onPress={() => setOpenRow(row)}
                  accessibilityRole="button"
                  accessibilityLabel={row.a11yLabel}
                >
                  <View style={styles.rowTop}>
                    <Text style={styles.time}>{row.time}</Text>
                    <KindIcon
                      size={EXPOSURE_OUTLOOK_UI.kindIconSize}
                      color={EXPOSURE_OUTLOOK_UI.kindIconColor}
                    />
                    <View
                      style={[
                        styles.ioBadge,
                        { backgroundColor: EXPOSURE_IO_CONFIG[row.item.io].color },
                      ]}
                    >
                      <IoIcon size={EXPOSURE_OUTLOOK_UI.ioIconSize} color="#FFFFFF" />
                    </View>
                    <Text style={styles.place} numberOfLines={1}>
                      {row.place}
                    </Text>
                    <ChevronRight
                      size={EXPOSURE_OUTLOOK_UI.chevronSize}
                      color={EXPOSURE_OUTLOOK_UI.chevronColor}
                    />
                  </View>
                  <View style={styles.rowBottom}>
                    <View style={styles.barFlex}>
                      <ExposureOutlookRangeBar bar={row.bar} level={row.level} />
                    </View>
                    <Text
                      testID={`outlook-level-label-${row.level}`}
                      style={[styles.levelLabel, { color: levelColors.text }]}
                    >
                      {row.levelLabel}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </>
      )}

      {view.kind !== 'working' && view.footer.length > 0 && (
        <View style={styles.footer}>
          {view.footer.map(line => (
            <Text key={line} style={styles.footerText}>
              {line}
            </Text>
          ))}
        </View>
      )}

      <ExposureOutlookItemSheet row={openRow} dayType={dayType} onClose={() => setOpenRow(null)} />
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: EXPOSURE_OUTLOOK_UI.cardRadius,
    padding: EXPOSURE_OUTLOOK_UI.cardPadding,
    marginBottom: 20,
  },
  header: { fontSize: 17, fontWeight: '700', color: EXPOSURE_OUTLOOK_UI.textColor },
  workingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  message: { fontSize: 14, lineHeight: 20, color: EXPOSURE_OUTLOOK_UI.mutedTextColor },
  messageBlock: { marginTop: 10 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  summaryDot: { width: 10, height: 10, borderRadius: 5 },
  summary: { flex: 1, fontSize: 14, fontWeight: '600' },
  rows: { marginTop: 8 },
  row: {
    minHeight: EXPOSURE_OUTLOOK_UI.rowMinHeight,
    paddingVertical: EXPOSURE_OUTLOOK_UI.rowPaddingVertical,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: EXPOSURE_OUTLOOK_UI.dividerColor,
    gap: 6,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  time: {
    width: EXPOSURE_OUTLOOK_UI.timeColumnWidth,
    fontSize: 14,
    fontWeight: '700',
    color: EXPOSURE_OUTLOOK_UI.textColor,
  },
  ioBadge: {
    width: EXPOSURE_OUTLOOK_UI.ioIconBadgeSize,
    height: EXPOSURE_OUTLOOK_UI.ioIconBadgeSize,
    borderRadius: EXPOSURE_OUTLOOK_UI.ioIconBadgeSize / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  place: { flex: 1, fontSize: 15, fontWeight: '600', color: EXPOSURE_OUTLOOK_UI.textColor },
  rowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginLeft: EXPOSURE_OUTLOOK_UI.timeColumnWidth + 8,
  },
  barFlex: { flex: 1 },
  levelLabel: {
    minWidth: EXPOSURE_OUTLOOK_UI.levelLabelMinWidth,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'right',
  },
  footer: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: EXPOSURE_OUTLOOK_UI.dividerColor,
    gap: 2,
  },
  footerText: { fontSize: 12, color: EXPOSURE_OUTLOOK_UI.mutedTextColor },
});

export default ExposureTomorrowCard;
