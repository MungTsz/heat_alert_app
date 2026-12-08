// src/utils/exposureWarning.ts
import { EXPOSURE_OUTLOOK_COPY, EXPOSURE_WARNING_COPY } from '../config/alertCopy';
import { EXPOSURE_LEVEL_CONFIG, EXPOSURE_WARNING_CONFIG } from '../config/exposureLevelConfig';
import { EXPOSURE_OUTLOOK_CONFIG } from '../config/exposureOutlookConfig';
import { AlertPerson } from '../types/alerts';
import { ExposureIo, ExposurePointKind } from '../types/exposure';
import { OutlookWho } from '../types/exposureOutlook';
import { adviceGroupFor } from './alertProfile';
import { formatRoadName } from './exposureFormat';
import { formatHourLabel } from './exposureHourlyBuckets';
import { PersistentExposure, levelRank } from './exposureLevel';
import { OutlookRowView, outlookActionKeyFor } from './exposureOutlookView';

// The opt-in exposure warning: at most one message an evening, for the
// owner and every family member together. Pure — the service gathers the
// outlooks and days, this decides what is said.
//
// ① Tomorrow: a usual time forecast at or above the person's warning level
//    compared with their own usual (the Tomorrow card's warning rows).
// ② These days: exposure at the person's level on 2+ days in a row
//    (persistentExposureFor). Told once per episode, again only if the
//    level rises.

export type ExposureWarningSubject = { pid: string; who: OutlookWho; person: AlertPerson };

export type ExposureWarningEntry = {
  subject: ExposureWarningSubject;
  // Tomorrow's warning rows (empty when nothing to watch).
  tomorrow: OutlookRowView[];
  // These days, only when it is to be told now (see recentToTell).
  recent: PersistentExposure | null;
};

export type ExposureWarningMessage = {
  title: string;
  body: string;
  // The person the message opens on when tapped.
  pid: string;
};

// ---- ② episodes ------------------------------------------------------------

// A "these days" episode already told: its first and latest high day, at
// which level it was last told.
export type RecentEpisode = { startDate: string; endDate: string; levelRank: number };

// Tell at the start of an episode and when it gets worse; stay quiet while
// it carries on at the same level; forget it once the streak is broken, so
// the next one is told again. The same episode = the streak overlaps the
// one told (its window slides forward on a long episode, so comparing start
// days alone would tell it again every week); a streak starting after the
// told one ended is a new episode, even if an evening was missed between.
export const recentToTell = (
  status: PersistentExposure,
  previous: RecentEpisode | undefined,
): { tell: boolean; next: RecentEpisode | undefined } => {
  if (!status.warn || !status.level) return { tell: false, next: undefined };
  const rank = levelRank(status.level.level);
  const startDate = status.days[0].date;
  const endDate = status.days[status.days.length - 1].date;
  const sameEpisode = previous !== undefined && startDate <= previous.endDate;
  if (!sameEpisode || rank > (previous?.levelRank ?? -1)) {
    return { tell: true, next: { startDate, endDate, levelRank: rank } };
  }
  return { tell: false, next: { ...previous, endDate } };
};

// ---- Words -----------------------------------------------------------------

const nameOf = (who: OutlookWho): string | null => (who.kind === 'family' ? who.name : null);
const whoseOf = (who: OutlookWho): string =>
  who.kind === 'family' ? EXPOSURE_OUTLOOK_COPY.possessive(who.name) : EXPOSURE_OUTLOOK_COPY.yourPossessive;

// "walk", "ride", "MTR trip", "time outdoors", "at home".
export const whatOf = (io: ExposureIo, kind: ExposurePointKind): string => {
  const key = outlookActionKeyFor({ io, kind });
  return key === 'indoorStay'
    ? EXPOSURE_WARNING_COPY.whatIndoors[io] ?? EXPOSURE_WARNING_COPY.whatIndoors['Other Indoor']
    : EXPOSURE_WARNING_COPY.what[key];
};

const roadOf = (road: string | null): string | null => (road ? formatRoadName(road) : null);

// "for you and Mum" — only when more than the owner alone is in it.
const forWhom = (subjects: ExposureWarningSubject[]): string => {
  const names = subjects.map(s => nameOf(s.who) ?? EXPOSURE_WARNING_COPY.you);
  return subjects.length === 1 && subjects[0].who.kind === 'self' ? '' : EXPOSURE_WARNING_COPY.forWhom(names);
};

const recentAction = (recent: PersistentExposure, subject: ExposureWarningSubject): string | null => {
  if (!recent.source) return null;
  const key = outlookActionKeyFor(recent.source);
  const time = formatHourLabel(recent.source.hour);
  const name = nameOf(subject.who);
  const sentences = [
    name ? EXPOSURE_WARNING_COPY.recentAction[key].family(name, time) : EXPOSURE_WARNING_COPY.recentAction[key].self(time),
  ];
  if (adviceGroupFor(subject.person, EXPOSURE_OUTLOOK_CONFIG.sensitivityHazard) === 'asthma') {
    sentences.push(name ? EXPOSURE_OUTLOOK_COPY.inhaler.family(name) : EXPOSURE_OUTLOOK_COPY.inhaler.self);
  }
  return sentences.join(' ');
};

const recentLevelLine = (recent: PersistentExposure): string =>
  EXPOSURE_WARNING_COPY.recentLevelLine(
    (recent.percentArPerHour ?? 0).toFixed(EXPOSURE_LEVEL_CONFIG.decimals),
    recent.level?.aqhiLabel ?? '',
  );

// The tab's "these days" banner: the same words as the push.
export const recentBannerFor = (
  status: PersistentExposure,
  subject: ExposureWarningSubject,
): { title: string; lines: string[] } | null => {
  if (!status.warn || !status.level) return null;
  const lines = [recentLevelLine(status)];
  if (status.source) {
    lines.push(
      EXPOSURE_WARNING_COPY.recentSourceLine(
        formatHourLabel(status.source.hour),
        whatOf(status.source.io, status.source.kind),
        roadOf(status.source.road),
      ),
    );
  }
  const action = recentAction(status, subject);
  if (action) lines.push(action);
  return { title: EXPOSURE_WARNING_COPY.bannerTitle(status.level.level, status.days.length), lines };
};

// ---- The message -------------------------------------------------------------

type TimedRow = { row: OutlookRowView; subject: ExposureWarningSubject };

const composeTomorrow = (timed: TimedRow[], people: ExposureWarningSubject[]): { title: string; lines: string[] } => {
  if (timed.length === 1) {
    const { row, subject } = timed[0];
    const what = whatOf(row.item.io, row.item.kind);
    const name = nameOf(subject.who);
    return {
      title: name
        ? EXPOSURE_WARNING_COPY.tomorrowOneTitleFamily(name, row.time, what)
        : EXPOSURE_WARNING_COPY.tomorrowOneTitle(row.time, what),
      lines: [
        EXPOSURE_WARNING_COPY.tomorrowOneLine(
          roadOf(row.item.road),
          EXPOSURE_WARNING_COPY.compare[row.level],
          whoseOf(subject.who),
        ),
        row.action ?? '',
      ].filter(Boolean),
    };
  }
  const several = people.length > 1;
  const lines = timed.slice(0, EXPOSURE_WARNING_CONFIG.maxTomorrowLines).map(({ row, subject }) =>
    EXPOSURE_WARNING_COPY.tomorrowLine(
      several ? EXPOSURE_WARNING_COPY.personPrefix(nameOf(subject.who) ?? EXPOSURE_WARNING_COPY.youName) : '',
      row.time,
      whatOf(row.item.io, row.item.kind),
      roadOf(row.item.road),
      EXPOSURE_WARNING_COPY.compare[row.level],
    ),
  );
  if (timed.length > EXPOSURE_WARNING_CONFIG.maxTomorrowLines) {
    lines.push(EXPOSURE_WARNING_COPY.more(timed.length - EXPOSURE_WARNING_CONFIG.maxTomorrowLines));
  }
  return {
    title: EXPOSURE_WARNING_COPY.tomorrowManyTitle(timed.length, forWhom(people)),
    lines: [...lines, EXPOSURE_WARNING_COPY.tapForMore],
  };
};

// One message for everyone, or null when nobody has anything to watch.
// "These days" leads when there is one (the bigger picture), with tomorrow
// as one line; otherwise tomorrow's times in clock order.
export const composeExposureWarning = (entries: ExposureWarningEntry[]): ExposureWarningMessage | null => {
  const recent = entries.filter(e => e.recent?.warn && e.recent.level);
  const timed: TimedRow[] = entries
    .flatMap(e => e.tomorrow.map(row => ({ row, subject: e.subject })))
    .sort((a, b) => a.row.item.hour - b.row.item.hour);
  const tomorrowPeople = entries.filter(e => e.tomorrow.length > 0).map(e => e.subject);
  if (recent.length === 0 && timed.length === 0) return null;

  if (recent.length === 0) {
    const { title, lines } = composeTomorrow(timed, tomorrowPeople);
    return { title, body: lines.join('\n'), pid: timed[0].subject.pid };
  }

  const lead = recent[0];
  const leadRecent = lead.recent as PersistentExposure;
  let title: string;
  let lines: string[];
  if (recent.length === 1) {
    title = EXPOSURE_WARNING_COPY.recentTitle(
      nameOf(lead.subject.who),
      leadRecent.level?.level ?? '',
      leadRecent.days.length,
    );
    lines = [recentLevelLine(leadRecent)];
    if (timed.length === 0 && leadRecent.source) {
      lines.push(
        EXPOSURE_WARNING_COPY.recentSourceLine(
          formatHourLabel(leadRecent.source.hour),
          whatOf(leadRecent.source.io, leadRecent.source.kind),
          roadOf(leadRecent.source.road),
        ),
      );
      const action = recentAction(leadRecent, lead.subject);
      if (action) lines.push(action);
    }
  } else {
    title = EXPOSURE_WARNING_COPY.recentManyTitle(recent.map(e => nameOf(e.subject.who) ?? EXPOSURE_WARNING_COPY.you));
    lines = recent.map(e =>
      EXPOSURE_WARNING_COPY.recentPersonLine(
        EXPOSURE_WARNING_COPY.personPrefix(nameOf(e.subject.who) ?? EXPOSURE_WARNING_COPY.youName),
        e.recent?.level?.level ?? '',
        e.recent?.days.length ?? 0,
        e.recent?.level?.aqhiLabel ?? '',
      ),
    );
  }
  if (timed.length > 0) {
    lines.push(EXPOSURE_WARNING_COPY.mergedTomorrowLine(timed.length, forWhom(tomorrowPeople)));
  }
  if (timed.length > 0 || recent.length > 1) lines.push(EXPOSURE_WARNING_COPY.tapForMore);
  return { title, body: lines.join('\n'), pid: lead.subject.pid };
};
