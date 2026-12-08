// src/components/ExposureTomorrowCard.tsx
import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { EXPOSURE_OUTLOOK_COPY } from '../config/alertCopy';
import { EXPOSURE_OUTLOOK_UI } from '../config/exposureOutlookConfig';
import { AlertPerson } from '../types/alerts';
import { ExposureOutlookState, OUTLOOK_SELF, OutlookWho } from '../types/exposureOutlook';
import { outlookCardViewFor } from '../utils/exposureOutlookView';
import ExposureOutlookRow from './ExposureOutlookRow';
import ExposureOutlookItemSheet, { ExposureOutlookSheetContent } from './ExposureOutlookItemSheet';

type Props = {
  state: ExposureOutlookState;
  // The person's answers (the owner's About you, or a family member's) —
  // they decide from which level a time is a warning, and never leave the
  // phone.
  person: AlertPerson;
  // The HK day the outlook is for (YYYY-MM-DD).
  date: string;
  // Whose card it is: the owner ("your") or a family member ("Remind Mum
  // to …").
  who?: OutlookWho;
};

// How tomorrow's expected exposure at the person's usual places and hours
// compares with their own usual: a verdict first, then only the times to
// watch, each with one thing to do. Every other time is one button away,
// in a sheet — never unfolded on the tab, where it would push MY DAY down.
// Every word comes from outlookCardViewFor (pure, snapshot-tested through
// the samples); this only lays it out. In-app only — nothing here sends a
// notification.
const ExposureTomorrowCard: React.FC<Props> = ({ state, person, date, who = OUTLOOK_SELF }) => {
  const view = useMemo(() => outlookCardViewFor(state, person, date, who), [state, person, date, who]);
  const [sheet, setSheet] = useState<ExposureOutlookSheetContent | null>(null);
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

      {view.kind === 'message' && <Text style={[styles.message, styles.messageBlock]}>{view.message}</Text>}

      {view.kind === 'rows' && (
        <>
          <View style={[styles.verdict, { backgroundColor: EXPOSURE_OUTLOOK_UI.verdictBackground[view.verdict.tone] }]}>
            <Text style={[styles.verdictTitle, { color: EXPOSURE_OUTLOOK_UI.verdictText[view.verdict.tone] }]}>
              {view.verdict.title}
            </Text>
            {view.verdict.detail && (
              <Text style={[styles.verdictDetail, { color: EXPOSURE_OUTLOOK_UI.verdictText[view.verdict.tone] }]}>
                {view.verdict.detail}
              </Text>
            )}
          </View>
          {view.warnings.map(row => (
            <ExposureOutlookRow key={row.key} row={row} onPress={() => setSheet({ kind: 'row', row })} />
          ))}
          {view.others.length > 0 && (
            <TouchableOpacity
              testID="outlook-other-times"
              style={styles.othersButton}
              onPress={() =>
                setSheet({ kind: 'list', title: EXPOSURE_OUTLOOK_COPY.otherTimesTitle, rows: view.others })
              }
              accessibilityRole="button"
            >
              <Text style={styles.othersText}>{EXPOSURE_OUTLOOK_COPY.otherTimes(view.others.length)}</Text>
              <ChevronRight size={EXPOSURE_OUTLOOK_UI.chevronSize} color={EXPOSURE_OUTLOOK_UI.chevronColor} />
            </TouchableOpacity>
          )}
        </>
      )}

      {view.kind !== 'working' &&
        view.footer.map(line => (
          <Text key={line} style={styles.footerText}>
            {line}
          </Text>
        ))}

      <ExposureOutlookItemSheet content={sheet} dayType={dayType} onClose={() => setSheet(null)} />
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
  verdict: {
    borderRadius: EXPOSURE_OUTLOOK_UI.verdictRadius,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 10,
    marginBottom: 4,
    gap: 2,
  },
  verdictTitle: { fontSize: 15, fontWeight: '700' },
  verdictDetail: { fontSize: 13 },
  othersButton: {
    minHeight: EXPOSURE_OUTLOOK_UI.rowMinHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: EXPOSURE_OUTLOOK_UI.dividerColor,
  },
  othersText: { fontSize: 14, fontWeight: '600', color: EXPOSURE_OUTLOOK_UI.textColor },
  footerText: { marginTop: 10, fontSize: 12, color: EXPOSURE_OUTLOOK_UI.mutedTextColor },
});

export default ExposureTomorrowCard;
