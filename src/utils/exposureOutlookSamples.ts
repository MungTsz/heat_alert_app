// src/utils/exposureOutlookSamples.ts
import { AlertPerson } from '../types/alerts';
import {
  ExposureOutlook,
  ExposureOutlookItem,
  ExposureOutlookState,
  OUTLOOK_SELF,
  OutlookWho,
} from '../types/exposureOutlook';
import { summarizePerson } from './alertProfile';
import { EXPOSURE_OUTLOOK_COPY } from '../config/alertCopy';
import { OutlookRowView, outlookCardViewFor, outlookItemDetailFor } from './exposureOutlookView';

// SAMPLE OUTLOOKS — for the development-only "Tomorrow" preview (App
// settings → "Preview Exposure Tomorrow") and the snapshot catalogue in
// __tests__/exposureOutlookSamples.test.ts. Never used by the Exposure tab:
// the real card only ever shows what the exposure backend sends, so
// nothing here can reach it.

export type ExposureOutlookSample = {
  key: string;
  title: string;
  // What the sample shows off, for whoever reviews it.
  note: string;
  person: AlertPerson;
  // Whose card: the owner unless a family member is named.
  who?: OutlookWho;
  date: string;
  state: ExposureOutlookState;
};

const DATE = '2026-12-04'; // a Friday
const WEEKEND_DATE = '2026-12-05'; // a Saturday
const COMPUTED_AT_MS = Date.UTC(2026, 11, 3, 10, 5); // 6:05 pm HK
const AS_OF = '2026-12-03'; // the routine learnt up to the day before

const ADULT: AlertPerson = { ageBand: 'adult', hasAsthma: false };
const ADULT_ASTHMA: AlertPerson = { ageBand: 'adult', hasAsthma: true };
const CHILD: AlertPerson = { ageBand: 'child', hasAsthma: false };
const OLDER: AlertPerson = { ageBand: 'older', hasAsthma: false };
const OLDER_ASTHMA: AlertPerson = { ageBand: 'older', hasAsthma: true };
const MUM: OutlookWho = { kind: 'family', name: 'Mum' };

const item = (overrides: Partial<ExposureOutlookItem> & Pick<ExposureOutlookItem, 'hour'>): ExposureOutlookItem => ({
  kind: 'stay',
  io: 'Home',
  road: null,
  leadHours: 14,
  usual: { p25: 0.6, p50: 0.7, p75: 0.85 },
  usualDays: 12,
  expected: 0.72,
  level: 'usual',
  ...overrides,
});

// A weekday with every level: home in the morning as usual, a bus ride
// higher, a long walk much higher, the office higher, and an MTR ride the
// backend couldn't score.
const MIXED_ITEMS: ExposureOutlookItem[] = [
  item({ hour: 7, leadHours: 13 }),
  item({
    hour: 8,
    kind: 'route',
    io: 'Vehicle',
    road: 'NATHAN ROAD',
    usual: { p25: 0.9, p50: 1.1, p75: 1.3 },
    expected: 1.7,
    level: 'higher',
    leadHours: 14,
  }),
  item({
    hour: 9,
    io: 'Office',
    usual: { p25: 0.5, p50: 0.6, p75: 0.7 },
    expected: 0.95,
    level: 'higher',
    leadHours: 15,
  }),
  item({
    hour: 12,
    kind: 'route',
    io: 'Outdoor',
    road: 'QUEEN’S ROAD CENTRAL',
    usual: { p25: 1.2, p50: 1.5, p75: 1.8 },
    expected: 3.1,
    level: 'much_higher',
    leadHours: 18,
    usualDays: 9,
  }),
  item({
    hour: 18,
    kind: 'route',
    io: 'MTR',
    usual: null,
    expected: null,
    level: 'unavailable',
    leadHours: 24,
    usualDays: null,
  }),
];

const outlook = (overrides: Partial<ExposureOutlook>): ExposureOutlook => ({
  date: DATE,
  status: 'ready',
  dayType: 'weekday',
  asOf: AS_OF,
  computedAtMs: COMPUTED_AT_MS,
  progress: null,
  items: [],
  ...overrides,
});

const loaded = (o: ExposureOutlook, gaveUp = false): ExposureOutlookState => ({
  phase: 'loaded',
  outlook: o,
  gaveUp,
});

export const EXPOSURE_OUTLOOK_SAMPLES: ExposureOutlookSample[] = [
  {
    key: 'mixed-adult',
    title: 'Every level — adult',
    note: 'Usual, higher, much higher and unavailable rows. A general adult is warned from “Much higher” only: one time to watch, the rest folded away.',
    person: ADULT,
    date: DATE,
    state: loaded(outlook({ items: MIXED_ITEMS })),
  },
  {
    key: 'mixed-older',
    title: 'Every level — older adult',
    note: 'The same day and the same labels; an older adult is warned one level earlier, from “Higher”: three times to watch.',
    person: OLDER,
    date: DATE,
    state: loaded(outlook({ items: MIXED_ITEMS })),
  },
  {
    key: 'mixed-child',
    title: 'Every level — child',
    note: 'Children are warned one level earlier, like older adults.',
    person: CHILD,
    date: DATE,
    state: loaded(outlook({ items: MIXED_ITEMS })),
  },
  {
    key: 'mixed-asthma',
    title: 'Every level — adult with asthma',
    note: 'Asthma warns an adult one level earlier, and every action adds the inhaler.',
    person: ADULT_ASTHMA,
    date: DATE,
    state: loaded(outlook({ items: MIXED_ITEMS })),
  },
  {
    key: 'all-usual',
    title: 'All as usual',
    note: 'A calm day for a general adult: “Nothing to watch”.',
    person: ADULT,
    date: DATE,
    state: loaded(
      outlook({
        items: [
          item({ hour: 7 }),
          item({ hour: 9, io: 'School', usual: { p25: 0.4, p50: 0.5, p75: 0.6 }, expected: 0.52 }),
        ],
      }),
    ),
  },
  {
    key: 'all-unavailable',
    title: 'No forecast for any time',
    note: 'Every row dashed grey with "--", no numbers.',
    person: ADULT,
    date: DATE,
    state: loaded(
      outlook({
        items: [
          item({ hour: 8, usual: null, expected: null, level: 'unavailable', usualDays: null }),
          item({ hour: 17, kind: 'route', io: 'MTR', usual: null, expected: null, level: 'unavailable', usualDays: null }),
        ],
      }),
    ),
  },
  {
    key: 'weekend',
    title: 'A weekend day',
    note: 'A “Higher” walk is not a warning for a general adult: calm verdict, the row folded under Other times. Footer says weekend days; no computed time sent.',
    person: ADULT,
    date: WEEKEND_DATE,
    state: loaded(
      outlook({
        date: WEEKEND_DATE,
        dayType: 'weekend',
        computedAtMs: null,
        items: [
          item({
            hour: 15,
            kind: 'route',
            io: 'Outdoor',
            road: 'TAI TAM RESERVOIR ROAD',
            usual: { p25: 1, p50: 1.2, p75: 1.4 },
            expected: 1.9,
            level: 'higher',
            leadHours: null,
            usualDays: 5,
          }),
        ],
      }),
    ),
  },
  {
    key: 'family-mum',
    title: 'Mum’s day — older adult with asthma',
    note: 'A family member: the same labels, warned from “Higher”, every action a reminder to pass on, plus the inhaler.',
    person: OLDER_ASTHMA,
    who: MUM,
    date: DATE,
    state: loaded(outlook({ items: MIXED_ITEMS })),
  },
  {
    key: 'family-stale',
    title: 'Mum’s days out of date',
    note: 'A family member’s days only come from imports, so the message asks for her recent days.',
    person: OLDER,
    who: MUM,
    date: DATE,
    state: loaded(outlook({ status: 'stale' })),
  },
  {
    key: 'family-learning',
    title: 'Learning Mum’s routine',
    note: 'Progress said about her days.',
    person: OLDER,
    who: MUM,
    date: DATE,
    state: loaded(outlook({ status: 'learning', progress: { daysSeen: 2, daysNeeded: 6 } })),
  },
  {
    key: 'empty',
    title: 'No usual times tomorrow',
    note: 'Ready, but the routine has nothing for this day.',
    person: ADULT,
    date: DATE,
    state: loaded(outlook({ items: [] })),
  },
  {
    key: 'loading',
    title: 'First fetch',
    note: 'Before the backend has answered.',
    person: ADULT,
    date: DATE,
    state: { phase: 'loading' },
  },
  {
    key: 'computing',
    title: 'Computing',
    note: 'The backend is working it out; the hook polls.',
    person: ADULT,
    date: DATE,
    state: loaded(outlook({ status: 'computing', computedAtMs: null })),
  },
  {
    key: 'computing-gave-up',
    title: 'Still computing after the last poll',
    note: 'Polling stopped; pull to refresh starts it again.',
    person: ADULT,
    date: DATE,
    state: loaded(outlook({ status: 'computing', computedAtMs: null }), true),
  },
  {
    key: 'learning',
    title: 'Learning the routine',
    note: 'With progress from the backend.',
    person: ADULT,
    date: DATE,
    state: loaded(outlook({ status: 'learning', progress: { daysSeen: 4, daysNeeded: 6 } })),
  },
  {
    key: 'learning-weekend',
    title: 'Learning the weekend routine',
    note: 'Progress counted in weekend days.',
    person: ADULT,
    date: WEEKEND_DATE,
    state: loaded(
      outlook({
        date: WEEKEND_DATE,
        dayType: 'weekend',
        status: 'learning',
        progress: { daysSeen: 1, daysNeeded: 4 },
      }),
    ),
  },
  {
    key: 'learning-no-progress',
    title: 'Learning, progress unknown',
    note: 'Neither /outlook nor /routine sent a progress.',
    person: ADULT,
    date: DATE,
    state: loaded(outlook({ status: 'learning' })),
  },
  {
    key: 'stale',
    title: 'Routine out of date',
    note: 'The backend’s routine is too old to trust.',
    person: ADULT,
    date: DATE,
    state: loaded(outlook({ status: 'stale' })),
  },
  {
    key: 'error',
    title: 'Backend error',
    note: 'The backend answered with an error status — empty state, no numbers.',
    person: ADULT,
    date: DATE,
    state: loaded(outlook({ status: 'error' })),
  },
  {
    key: 'unavailable',
    title: 'Not configured / call failed',
    note: 'No exposure backend, or the request failed.',
    person: ADULT,
    date: DATE,
    state: { phase: 'unavailable' },
  },
];

// One sample in words — what the card and each row's sheet say — for the
// snapshot catalogue. The rows behind "Other times" are listed too.
export const describeOutlookSample = (sample: ExposureOutlookSample): string => {
  const who = sample.who ?? OUTLOOK_SELF;
  const view = outlookCardViewFor(sample.state, sample.person, sample.date, who);
  const lines = [
    `## ${sample.key} — ${sample.title}`,
    `For: ${who.kind === 'family' ? `${who.name} (family) · ` : ''}${summarizePerson(sample.person)}`,
    view.header,
  ];
  if (view.kind === 'working') lines.push(`[spinner] ${view.message}`);
  if (view.kind === 'message') lines.push(`(${view.reason}) ${view.message}`);
  if (view.kind === 'rows') {
    lines.push(`Verdict [${view.verdict.tone}]: ${view.verdict.title}${view.verdict.detail ? ` — ${view.verdict.detail}` : ''}`);
    const dayType = sample.state.phase === 'loaded' ? sample.state.outlook.dayType : null;
    const describeRow = (row: OutlookRowView) => {
      lines.push(`- ${row.time} · ${row.item.kind} ${row.item.io} · ${row.place} · ${row.levelLabel}`);
      if (row.action) lines.push(`    → ${row.action}`);
      const detail = outlookItemDetailFor(row, dayType);
      lines.push(`    Sheet: ${detail.title} — ${detail.levelPhrase}`);
      if (detail.usual) lines.push(`    [Usual ${detail.usual}] [Tomorrow ${detail.expected}] ${EXPOSURE_OUTLOOK_COPY.unit}`);
      if (detail.meta) lines.push(`    ${detail.meta}`);
    };
    view.warnings.forEach(describeRow);
    if (view.others.length > 0) {
      lines.push(`[button → sheet] ${EXPOSURE_OUTLOOK_COPY.otherTimes(view.others.length)}`);
      view.others.forEach(describeRow);
    }
  }
  if (view.kind !== 'working') view.footer.forEach(line => lines.push(`Footer: ${line}`));
  return lines.join('\n');
};
