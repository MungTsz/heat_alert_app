import {
  composeExposureMorning,
  composeExposureWarning,
  ExposureWarningEntry,
  ExposureWarningSubject,
  MorningEntry,
  recentToTell,
  toldTimeOf,
} from '../exposureWarning';
import { outlookRowViewFor } from '../exposureOutlookView';
import { PersistentExposure, exposureLevelOf } from '../exposureLevel';
import { ALERT_MESSAGE_CONFIG } from '../../config/alertConfig';
import { AlertPerson } from '../../types/alerts';
import { ExposureOutlookItem, OUTLOOK_SELF } from '../../types/exposureOutlook';

const ADULT: AlertPerson = { ageBand: 'adult', hasAsthma: false };
const OLDER_ASTHMA: AlertPerson = { ageBand: 'older', hasAsthma: true };
const YOU: ExposureWarningSubject = { pid: 'local-device', who: OUTLOOK_SELF, person: ADULT };
const MUM: ExposureWarningSubject = { pid: 'person-mum', who: { kind: 'family', name: 'Mum' }, person: OLDER_ASTHMA };

const item = (over: Partial<ExposureOutlookItem> & Pick<ExposureOutlookItem, 'hour'>): ExposureOutlookItem => ({
  kind: 'stay',
  io: 'Home',
  road: null,
  leadHours: 14,
  usual: { p25: 1, p50: 1.2, p75: 1.4 },
  usualDays: 6,
  expected: 3,
  level: 'much_higher',
  ...over,
});
const rows = (subject: ExposureWarningSubject, items: ExposureOutlookItem[]) =>
  items.map(i => outlookRowViewFor(i, subject.person, subject.who)).filter(r => r.warn);

const YOUR_WALK = item({ hour: 12, kind: 'route', io: 'Outdoor', road: 'QUEEN’S ROAD CENTRAL' });
const MUM_WALK = item({ hour: 7, kind: 'route', io: 'Outdoor', road: 'TAI PO ROAD', level: 'higher' });
const MUM_MARKET = item({ hour: 11, io: 'Outdoor' });

const recent = (percentArPerHour: number, days: string[], source: PersistentExposure['source']): PersistentExposure => ({
  days: days.map(date => ({ date, total: percentArPerHour * 24, scoredHours: 24, percentArPerHour, complete: true })),
  warnLevel: 'Moderate',
  warn: days.length >= 2,
  percentArPerHour,
  level: exposureLevelOf(percentArPerHour),
  source,
});
const MUM_RECENT = recent(6.7, ['2026-12-06', '2026-12-07'], { hour: 11, io: 'Outdoor', kind: 'stay', road: null });

const entry = (subject: ExposureWarningSubject, tomorrow: ExposureOutlookItem[], r: PersistentExposure | null = null): ExposureWarningEntry => ({
  subject,
  tomorrow: rows(subject, tomorrow),
  recent: r,
});

const SCENARIOS: [string, ExposureWarningEntry[]][] = [
  ['① one time, you', [entry(YOU, [YOUR_WALK]), entry(MUM, [])]],
  ['① one time, Mum (inhaler once)', [entry(YOU, []), entry(MUM, [MUM_WALK])]],
  ['① several times, you and Mum', [entry(YOU, [YOUR_WALK]), entry(MUM, [MUM_WALK, MUM_MARKET])]],
  ['② these days, Mum', [entry(YOU, []), entry(MUM, [], MUM_RECENT)]],
  ['② + ①', [entry(YOU, [YOUR_WALK]), entry(MUM, [MUM_WALK], MUM_RECENT)]],
  [
    '② for you and Mum',
    [
      entry(YOU, [], recent(12, ['2026-12-06', '2026-12-07'], { hour: 8, io: 'Vehicle', kind: 'route', road: 'NATHAN ROAD' })),
      entry(MUM, [], MUM_RECENT),
    ],
  ],
];

describe('composeExposureWarning', () => {
  it('sends nothing when nobody has anything to watch', () => {
    expect(composeExposureWarning([entry(YOU, []), entry(MUM, [])])).toBeNull();
    // A general adult's "Higher" time is not a warning.
    expect(composeExposureWarning([entry(YOU, [item({ hour: 9, level: 'higher' })])])).toBeNull();
  });

  it('keeps every message within the push body limit', () => {
    SCENARIOS.forEach(([, entries]) => {
      const message = composeExposureWarning(entries);
      expect(message).not.toBeNull();
      expect(message!.body.length).toBeLessThanOrEqual(ALERT_MESSAGE_CONFIG.pushBodyMaxChars);
    });
  });

  it('opens on the person "these days" is about, else the first time to watch', () => {
    expect(composeExposureWarning(SCENARIOS[4][1])!.pid).toBe('person-mum');
    expect(composeExposureWarning(SCENARIOS[2][1])!.pid).toBe('person-mum'); // 7AM comes first
    expect(composeExposureWarning(SCENARIOS[0][1])!.pid).toBe('local-device');
  });

  it('speaks to the carer about Mum, never as "your"', () => {
    const message = composeExposureWarning(SCENARIOS[3][1])!;
    expect(`${message.title} ${message.body}`).not.toMatch(/\byour\b/i);
    expect(message.body).toContain('Remind Mum');
  });

  // The snapshot is the readable catalogue of every exposure warning —
  // review wording changes there.
  it('matches the reviewed wording', () => {
    const catalogue = SCENARIOS.map(([name, entries]) => {
      const m = composeExposureWarning(entries)!;
      return `## ${name}\n${m.title}\n${m.body}`;
    }).join('\n\n');
    expect(`\n${catalogue}\n`).toMatchSnapshot();
  });
});

describe('composeExposureMorning', () => {
  const told = (subject: ExposureWarningSubject, items: ExposureOutlookItem[]) => rows(subject, items).map(toldTimeOf);
  const morning = (subject: ExposureWarningSubject, today: ExposureOutlookItem[], toldItems: ExposureOutlookItem[]): MorningEntry => ({
    subject,
    today: rows(subject, today),
    told: told(subject, toldItems),
  });
  const MORNING: [string, MorningEntry[]][] = [
    ['still to watch, you', [morning(YOU, [YOUR_WALK], [YOUR_WALK])]],
    ['new overnight, Mum', [morning(MUM, [MUM_MARKET], [])]],
    ['back to usual, Mum (the name said once)', [morning(MUM, [], [MUM_WALK, MUM_MARKET])]],
    ['back to usual, everyone', [morning(YOU, [], [YOUR_WALK]), morning(MUM, [], [MUM_WALK, MUM_MARKET])]],
    ['some still, some back to usual', [morning(YOU, [YOUR_WALK], [YOUR_WALK]), morning(MUM, [MUM_MARKET], [MUM_WALK, MUM_MARKET])]],
  ];

  it('says nothing when nothing was told and nothing is to watch', () => {
    expect(composeExposureMorning([morning(YOU, [], []), morning(MUM, [], [])])).toBeNull();
  });

  it('keeps every morning message within the push body limit', () => {
    MORNING.forEach(([, entries]) =>
      expect(composeExposureMorning(entries)!.body.length).toBeLessThanOrEqual(ALERT_MESSAGE_CONFIG.pushBodyMaxChars),
    );
  });

  it('matches the reviewed wording', () => {
    const catalogue = MORNING.map(([name, entries]) => {
      const m = composeExposureMorning(entries)!;
      return `## ${name}\n${m.title}\n${m.body}`;
    }).join('\n\n');
    expect(`\n${catalogue}\n`).toMatchSnapshot();
  });
});

describe('recentToTell', () => {
  it('tells at the start, stays quiet while it carries on, tells again if it rises', () => {
    const first = recentToTell(MUM_RECENT, undefined);
    expect(first.tell).toBe(true);

    const same = recentToTell(recent(7, ['2026-12-06', '2026-12-07', '2026-12-08'], null), first.next);
    expect(same.tell).toBe(false);

    const worse = recentToTell(recent(11.5, ['2026-12-06', '2026-12-07', '2026-12-08'], null), same.next);
    expect(worse.tell).toBe(true);
  });

  it('forgets an episode once broken, so the next one is told', () => {
    const told = { startDate: '2026-12-01', endDate: '2026-12-03', levelRank: 1 };
    const over = recentToTell({ ...MUM_RECENT, warn: false, days: [], level: null }, told);
    expect(over).toEqual({ tell: false, next: undefined });
    // Even with the broken evening missed, a later streak is a new episode.
    expect(recentToTell(recent(6.5, ['2026-12-09', '2026-12-10'], null), told).tell).toBe(true);
  });

  it('doesn’t tell a long episode again as its window slides forward', () => {
    const told = { startDate: '2026-12-01', endDate: '2026-12-07', levelRank: 1 };
    const slid = recent(6.5, ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'], null);
    expect(recentToTell(slid, told)).toEqual({ tell: false, next: { ...told, endDate: '2026-12-08' } });
  });
});
