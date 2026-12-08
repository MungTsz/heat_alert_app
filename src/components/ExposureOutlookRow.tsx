// src/components/ExposureOutlookRow.tsx
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { EXPOSURE_OUTLOOK_LEVEL_COLORS, EXPOSURE_OUTLOOK_UI } from '../config/exposureOutlookConfig';
import { EXPOSURE_IO_CONFIG } from '../config/exposureIoConfig';
import { EXPOSURE_IO_ICONS, EXPOSURE_KIND_ICONS } from '../config/exposureIoIconConfig';
import { OutlookRowView } from '../utils/exposureOutlookView';
import ExposureOutlookRangeBar from './ExposureOutlookRangeBar';

type Props = { row: OutlookRowView; onPress: () => void };

// One usual time of tomorrow: time, what and where, the range bar with its
// level label (never colour alone), and on a warning its one action. Used
// on the card (warnings) and in the "Other times" sheet.
const ExposureOutlookRow: React.FC<Props> = ({ row, onPress }) => {
  const IoIcon = EXPOSURE_IO_ICONS[row.item.io];
  const KindIcon = EXPOSURE_KIND_ICONS[row.item.kind];
  const levelColors = EXPOSURE_OUTLOOK_LEVEL_COLORS[row.level];
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={row.a11yLabel}
    >
      <View style={styles.rowTop}>
        <Text style={styles.time}>{row.time}</Text>
        <KindIcon size={EXPOSURE_OUTLOOK_UI.kindIconSize} color={EXPOSURE_OUTLOOK_UI.kindIconColor} />
        <View style={[styles.ioBadge, { backgroundColor: EXPOSURE_IO_CONFIG[row.item.io].color }]}>
          <IoIcon size={EXPOSURE_OUTLOOK_UI.ioIconSize} color="#FFFFFF" />
        </View>
        <Text style={styles.place} numberOfLines={1}>
          {row.place}
        </Text>
        <ChevronRight size={EXPOSURE_OUTLOOK_UI.chevronSize} color={EXPOSURE_OUTLOOK_UI.chevronColor} />
      </View>
      <View style={styles.rowIndented}>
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
      {row.action && <Text style={[styles.rowIndented, styles.action]}>{row.action}</Text>}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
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
  rowIndented: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginLeft: EXPOSURE_OUTLOOK_UI.timeColumnWidth + 8,
  },
  action: {
    fontSize: 13,
    lineHeight: 18,
    color: EXPOSURE_OUTLOOK_UI.textColor,
    backgroundColor: EXPOSURE_OUTLOOK_UI.actionBackground,
    borderRadius: EXPOSURE_OUTLOOK_UI.actionRadius,
    overflow: 'hidden',
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  barFlex: { flex: 1 },
  levelLabel: {
    minWidth: EXPOSURE_OUTLOOK_UI.levelLabelMinWidth,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'right',
  },
});

export default ExposureOutlookRow;
