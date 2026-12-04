// src/config/exposureScreenConfig.ts
import { ALERT_UI } from './alertUiConfig';

// Words and limits for the Exposure tab. The tab is organised by person
// ("You", "Mum", …), never by device: whatever a person's days came from,
// they are one set of days.
export const EXPOSURE_SCREEN_COPY = {
  title: 'Exposure',
  myDayTitle: 'MY DAY',
  // The phone's owner on the person chips.
  youName: 'You',
  addPerson: 'Person',
  importA11y: 'Import days',
  // A chip's screen-reader text, with tomorrow's count when there is one.
  personChipA11y: (name: string, toWatch: number) =>
    toWatch > 0 ? `${name}, ${toWatch} to watch tomorrow` : name,
  // On the selected family chip: tapping it again opens their details.
  personChipHint: 'Opens their details',
  // The switch is right here, so the user never has to go and find it — and
  // the line says plainly that it uses location in the background.
  trackingOffText:
    'Track your day to see your exposure here. Uses your location even when the app is closed.',
  startTracking: 'Start tracking',
  // A family member's days only arrive by import.
  familyNoDays: (name: string) => `No days for ${name} yet. Tap + to import them.`,
  importing: 'Still processing the import — this can take a few minutes.',
  // The selected day's line above its map: "Today · 1.42 %AR·h".
  dayTotal: (value: number) => `${value.toFixed(2)} %AR·h`,
  // A report with nothing in it (ExposureReportView) — said plainly, in
  // place of zeros that would look like measurements.
  reportEmpty: 'No exposure data to show for this period.',
};

// The sheet for adding a family member or changing their details.
export const EXPOSURE_PERSON_SHEET_COPY = {
  newTitle: 'Someone new',
  editTitle: (name: string) => `${name}’s details`,
  nameLabel: 'Name',
  namePlaceholder: 'e.g. Mum',
  save: 'Save',
  cancel: 'Cancel',
  remove: (name: string) => `Remove ${name}`,
  removeTitle: (name: string) => `Remove ${name}?`,
  removeBody: (name: string) =>
    `${name} and their days are removed from this phone. Your saved places are kept.`,
  removeConfirm: 'Remove',
};

// The import screen's questions: whose days these are, and an optional
// label of the user's own (e.g. "Garmin") that is only kept as a record.
export const EXPOSURE_IMPORT_COPY = {
  whoseTitle: 'WHOSE DAYS ARE THESE?',
  someoneNew: 'Someone new',
  justLook: 'Just have a look',
  justLookHint: 'See this file’s exposure without adding it to anyone’s days.',
  labelTitle: 'LABEL (OPTIONAL)',
  newLabel: 'New label',
  labelPlaceholder: 'e.g. Apple Watch',
  addLabel: 'Add',
  // Said before importing: the newest upload wins where days overlap.
  replaces: (name: string) =>
    name === EXPOSURE_SCREEN_COPY.youName
      ? 'Hours already in your days are replaced by this file.'
      : `Hours already in ${name}’s days are replaced by this file.`,
  previewTarget: 'Preview',
  checkBackLater: (name: string) =>
    `This can take a few minutes. You can close this — ${name === EXPOSURE_SCREEN_COPY.youName ? 'your' : `${name}’s`} days update once it’s ready.`,
};

export const EXPOSURE_PEOPLE_CONFIG = {
  // Labels remembered per person, most recent first — enough for a watch,
  // a phone export and one more, without a long chip row.
  maxLabelsPerPerson: 6,
  maxLabelLength: 30,
  maxNameLength: 20,
};

// The person chips at the top of the tab.
export const EXPOSURE_PERSON_CHIP_UI = {
  // ≥ 44 pt touch targets.
  minHeight: 44,
  avatarSize: 28,
  // One colour per chip, in the order people were added ("You" first);
  // repeats after the last.
  avatarColors: ['#2F7A5B', '#B45309', '#3B6EA8', '#8B5CF6', '#C2410C', '#0F766E'],
  selectedBackground: '#1C1C1E',
  selectedText: '#FFFFFF',
  background: '#FFFFFF',
  borderColor: '#D8D8DE',
  textColor: '#1C1C1E',
  mutedTextColor: '#636366',
  // Tomorrow's count: the same red as an alert that is live now.
  badgeColor: ALERT_UI.badgeNowColor,
  badgeSize: 18,
};
