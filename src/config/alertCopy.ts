// src/config/alertCopy.ts
import {
  AdviceGroup,
  CaringFor,
  AgeGroup,
  HazardKind,
} from '../types/alerts';
import { AllClearMode, NoEventDays } from '../types/settings';
import { EnviActionId, KnownLocationContext, LocationContextSource } from '../types/envi';
import { MapLayer } from '../types/mapSettings';
import {
  ExposureDayType,
  ExposureOutlookLevel,
  ExposureOutlookRankedLevel,
} from '../types/exposureOutlook';

// Every user-facing word about alerts lives here, so a Traditional Chinese
// version later is a copy of this file rather than a hunt through logic.
// Rules from the design doc: spell out "Air quality" / "Heat index" (no
// AQHI/HKHI in titles), lead with the action, say "expected" for forecasts,
// no exclamation marks or scare words, describe people objectively.

// The age groups the app works out from the age range. `label` stands on
// its own in summaries ("Older adult · Asthma") and the card's "For you"
// line.
export const AGE_GROUP_COPY: Record<AgeGroup, { label: string }> = {
  child: { label: 'Child' },
  adult: { label: 'Adult' },
  older: { label: 'Older adult' },
};

// The age ranges' labels, built from AGE_BAND_CONFIG's ages (ageBandLabel)
// so the words always match the boundaries. En dash, as in print.
export const AGE_BAND_COPY = {
  under: (age: number) => `Under ${age}`,
  range: (min: number, max: number) => `${min}–${max}`,
  orOver: (age: number) => `${age} or over`,
};

// The two questions, asked of the phone's owner (About you) or about the
// person at a place. Only facts are asked — plain age ranges, never
// "older adult" — and the app works out the group.
export const PERSON_QUESTION_COPY = {
  self: {
    age: 'How old are you?',
    ageHint: 'Used only to tell children, adults and older adults apart.',
    asthma: 'Do you have asthma?',
  },
  // A family member on the Exposure tab.
  family: {
    age: 'How old are they?',
    ageHint: 'Children and older adults are warned earlier.',
    asthma: 'Do they have asthma?',
  },
  place: {
    age: 'How old is the person here?',
    ageHint:
      'If several people are here, pick the one who needs the most care, such as a young child or an older adult.',
    asthma: 'Does anyone here have asthma?',
  },
  // Under the choices once a range is picked: the group it gives.
  ageGroupResult: (group: string) => `Advice for: ${group}`,
  // Converted from an earlier answer, until a range is picked or confirmed.
  assumedAgeGroup: (group: string) =>
    `From your earlier answer we're treating this as: ${group}. Pick an age range to keep it right.`,
  // Under the asthma question: other conditions are no longer asked, but
  // earlier alerts are still one setting away.
  otherConditionHint: 'Have another condition? You can set earlier alerts under Advanced.',
  yes: 'Yes',
  no: 'No',
};

export const PERSON_SUMMARY_COPY = {
  partSeparator: ' · ',
  asthma: 'Asthma',
  age: (range: string) => `Age ${range}`,
  noAge: 'Age not given',
};

export const CARING_FOR_COPY: Record<CaringFor, string> = {
  self: 'For myself',
  family: 'For family or others',
};

export const HAZARD_COPY: Record<HazardKind, { name: string; lower: string }> = {
  heat: { name: 'Heat index', lower: 'heat index' },
  aqhi: { name: 'Air quality', lower: 'air quality' },
};

export const DELIVERY_SETTINGS_COPY = {
  eveningLabel: 'Evening heads-up',
  eveningDescription: "Tomorrow's outlook, after the afternoon forecast update",
  morningLabel: 'Morning reminder',
  morningDescription: 'Only on days with something to know',
  timeLabel: 'Time',
  breakingLabel: 'Breaking updates',
  breakingDescription:
    'Send right away when it gets worse than expected. Off: wait for the next heads-up or reminder.',
  noEventLabel: 'Days with no alerts',
  noEventDescription: 'A morning summary, or nothing at all',
  noEventOptions: { silent: 'Nothing', summary: 'Morning summary' } as Record<NoEventDays, string>,
};

export const ALL_CLEAR_COPY: Record<AllClearMode, string> = {
  auto: 'Auto',
  always: 'Always',
  off: 'Off',
};

export const PROFILE_EDITOR_COPY = {
  placeForQuestion: 'Who is this place for?',
  // Under the About you answers a place for yourself uses, until changed.
  ownAudienceHint: 'Your answers in About you',
  // Heading over a place for yourself's own answers (with a Reset link).
  ownAnswersTitle: 'Answers for this place',
  change: 'Change',
  familyHint: 'Alerts will suggest calling them.',
  hazardsTitle: 'Alert me about',
  advancedTitle: 'Advanced',
  advancedHint: 'The level each alert starts at. Change it only if the suggested one doesn’t suit you.',
  // Shown beside a hazard only once its level has been changed.
  reset: 'Reset',
  privacyNote: 'This stays on your phone and is never uploaded.',
  sheetTitle: 'Alert settings',
  save: 'Save',
  cancel: 'Cancel',
  // Under the questions: what the answers add up to, shown as they're
  // given, so people start learning the levels before any alert arrives.
  levelsResult: (heatLevel: string, aqhiLevel: string) =>
    `Alerts at heat index ${heatLevel} · air quality ${aqhiLevel}`,
};

// The Alerts tab: two summary rows (what is happening now, what was sent)
// that open their lists in a sheet, then how alerts reach you. Real app
// settings sit behind the header's gear.
export const ALERTS_SCREEN_COPY = {
  title: 'Alerts',
  sectionTitle: 'YOUR ALERTS',
  activeLabel: 'Active now',
  activeEmpty: 'No active alerts',
  // e.g. "Heat index · Your location and 2 more"
  activeSummary: (first: string, more: number) => (more > 0 ? `${first} and ${more} more` : first),
  recentLabel: 'Recent alerts',
  // The message log keeps a few days (ALERT_MESSAGE_LOG_CONFIG), so say how
  // far back the list goes rather than implying it is the full history.
  recentSummary: (count: number, days: number) =>
    `${count} sent in the last ${days} ${days === 1 ? 'day' : 'days'}`,
  recentEmpty: (days: number) => `Nothing sent in the last ${days} ${days === 1 ? 'day' : 'days'}`,
  urgent: 'Urgent',
  appSettingsLabel: 'App settings',
  appSettingsTitle: 'Settings',
};

export const NOTIFICATION_SOURCES_COPY = {
  title: 'NOTIFICATION SOURCES',
  subtitle: 'Choose where alerts are triggered from',
  currentLabel: 'Current Location',
  currentDescription: 'Alert me based on my live location',
  placesLabel: 'My Places',
  placesDescription: 'Alert me about my places, using who is there',
};

// Home's banner over the sky, for alerts at your own location. Each hazard
// reads like its card badge ("Heat index: Alert now"), joined into one line.
export const HOME_ALERT_COPY = {
  separator: ' · ',
  accessibilityHint: 'Opens the alert details',
};

// The Alerts tab's "About you" row and the sheet it opens.
export const ABOUT_YOU_COPY = {
  sectionTitle: 'ABOUT YOU',
  sectionSubtitle: 'Sets when alerts for your current location reach you',
  sheetTitle: 'About you',
};

// The two questions asked on first launch. Who the phone's owner is
// rarely changes, so they are asked once up front instead of sitting open in
// the Alerts tab. The age range must be picked before Continue (there is no
// skip answer); asthma starts on "No".
export const ONBOARDING_COPY = {
  eyebrow: 'WELCOME',
  title: 'Alerts that fit you',
  intro:
    'Heat and air quality affect people differently. Answer two quick questions and we’ll alert you at the right level.',
  laterHint: 'You can change this any time in Alerts.',
  continue: 'Continue',
  // Shown once instead, to people whose earlier answers had to be
  // converted (see profileMigration).
  reviewEyebrow: 'UPDATED',
  reviewTitle: 'Please check your details',
  reviewIntro:
    'We now ask just your age range and whether you have asthma. We’ve filled this in from your earlier answers — change anything that isn’t right.',
  reviewContinue: 'Confirm',
  // Under the disabled Continue / Confirm until an age range is picked.
  ageRequired: 'Pick your age range to continue.',
};

// Shown while confirming converted answers whose earlier alert levels were
// more careful than the new answers give: kept under Advanced, and the
// person picks whether to keep them.
export const KEPT_LEVELS_COPY = {
  // e.g. "Your earlier answers set alerts from heat index Extreme Caution."
  note: (levels: string) =>
    `Your earlier answers set alerts from ${levels}. We’ve kept this under Advanced so your alerts don’t come any later.`,
  levelsSeparator: ' and ',
  level: (hazardName: string, level: string) => `${hazardName.toLowerCase()} ${level}`,
  keep: 'Keep earlier alerts',
  reset: 'Use suggested',
};

// The one-line summary of a profile's levels, e.g. "Heat index Danger ·
// Air quality Very High" (or "Heat index off" for a switched-off hazard).
export const LEVEL_SUMMARY_COPY = {
  level: (hazardName: string, level: string) => `${hazardName} ${level}`,
  off: (hazardName: string) => `${hazardName} off`,
  separator: ' · ',
  allOff: 'Alerts off',
};

export const PLACE_ALERT_SUMMARY_COPY = {
  off: 'Alerts off',
  // e.g. "Older adult · Asthma · For family or others"
  summary: (person: string, caringFor: string) => `${person} · ${caringFor}`,
  // A place whose earlier answers were converted (see profileMigration),
  // until its alert sheet is saved.
  needsReview: 'Please check who is here',
};

export const CURRENT_LOCATION_LABEL = 'Your location';

// Advice, keyed by voice: 'self' speaks to the reader, 'family' asks them
// to call the person they set the place up for.
type Voiced = Record<CaringFor, string>;

const AQHI_GENERAL_ADVICE: Voiced = {
  self: 'Cut down outdoor time and hard exercise, especially near busy roads.',
  family: 'Call to remind them to cut down outdoor time, especially near busy roads.',
};
// Keyed by AdviceGroup (adviceGroupFor picks it from the answers). EPD
// advises children, older adults and people with heart or lung disease
// (asthma among them) to cut outdoor exertion from "High". A child's 'self'
// voice speaks to a child who owns the phone; 'family' to whoever looks
// after them. Needs a public-health review (asthma ideally by someone who
// knows respiratory disease).
export const AQHI_ADVICE: Record<AdviceGroup, Voiced> = {
  general: AQHI_GENERAL_ADVICE,
  child: {
    self: 'Play indoors today, and keep away from busy roads.',
    family: 'Call to make sure the children play indoors and keep away from busy roads.',
  },
  older: {
    self: 'Stay indoors where you can and cut down outdoor exertion.',
    family: 'Call to remind them to stay indoors and cut down outdoor exertion.',
  },
  asthma: {
    self: 'Cut down outdoor exertion, keep your reliever inhaler with you, and follow your asthma plan if symptoms start.',
    family: 'Call to remind them to cut down outdoor exertion and keep their reliever inhaler with them.',
  },
};

// EPD's "Serious" advice applies to everyone, whoever the place is for.
export const AQHI_URGENT_ADVICE: Voiced = {
  self: 'Everyone should cut down outdoor activity and exertion as much as possible.',
  family: 'Call to remind them to stay indoors and avoid exertion.',
};

const HEAT_GENERAL_ADVICE: Voiced = {
  self: 'Drink water, keep outdoor activity to early morning or evening, and watch for dizziness, headache or nausea.',
  family: 'Call to remind them to drink water and stay somewhere cool.',
};

// HKO singles out older adults and young children: for them it's staying
// somewhere cool, not only pacing outdoor activity. Hot weather can also
// set off asthma, so its sentence keeps the inhaler at hand.
export const HEAT_ADVICE: Record<AdviceGroup, Voiced> = {
  general: HEAT_GENERAL_ADVICE,
  child: {
    self: 'Drink water often, play in the shade or indoors, and tell an adult if you feel hot or unwell.',
    family: 'Call to make sure the children drink water often and play in the shade or indoors.',
  },
  older: {
    self: 'Stay somewhere cool or air-conditioned, drink water, and avoid going out in the hottest hours.',
    family: 'Call to remind them to stay somewhere cool, drink water and avoid the hottest hours.',
  },
  asthma: {
    self: 'Stay somewhere cool, drink water, and keep your reliever inhaler with you.',
    family: 'Call to remind them to stay somewhere cool and keep their reliever inhaler with them.',
  },
};

// Heat's peer of AQHI_URGENT_ADVICE, at Extreme Danger: past the point
// where pacing yourself is enough, whoever the place is for.
export const HEAT_URGENT_ADVICE: Voiced = {
  self: 'Everyone should avoid outdoor activity, stay somewhere cool and drink water.',
  family: 'Call to check on them now and make sure they are somewhere cool.',
};

// Home's Environmental Index card and the sheet it opens. Users only ever
// see "Environmental Index", never the code name ENVI. The explainer says
// what it is, not how it is worked out — that stays out of the UI on
// purpose.
export const ENVI_COPY = {
  title: 'Environmental Index',
  explainer:
    'Your overall outdoor risk from heat and air quality, from 1 (low) to 5 (serious).',
  unavailable: '--',
  // The card's bottom bar, which opens the recommendations sheet.
  moreLink: 'Detailed recommendations',
  // Above the band's two arrows.
  nowMarker: 'Now',
  peakMarker: "Today's peak",
  // Sheet titles: tapping the index opens its forecast; the bottom bar
  // opens the recommendations.
  forecastTitle: 'Forecast',
  recommendationsTitle: 'Recommendations',
  // Recommendations sheet sections.
  meaningHeading: 'What it means',
  riskHeading: 'Health risk',
  adviceHeading: 'Recommended actions',
  linksHeading: 'Official guidance',
  // Screen-reader wording for the card: "Environmental Index 3, High".
  levelLabel: (level: number, name: string) => `Environmental Index ${level}, ${name}`,
  unavailableLabel: 'Environmental Index not available',
  forecastHint: 'Opens the forecast',
  detailsHint: 'Opens detailed recommendations',
};

// The one plain-language line under the level: how heat and air feel right
// now, e.g. "Air quality is good, but it's very hot." Keyed by each
// hazard's own level name, so it can never disagree with the level tables.
// Heat's lowest level is "not too hot" rather than "comfortable": in winter
// a heat index under 27°C can be cold.
export const ENVI_SUMMARY_COPY = {
  heat: {
    'No Caution': "it's not too hot",
    Caution: "it's warm",
    'Extreme Caution': "it's hot",
    Danger: "it's very hot",
    'Extreme Danger': "it's dangerously hot",
  } as Record<string, string>,
  aqhi: {
    Low: 'air quality is good',
    Moderate: 'air quality is fair',
    High: 'air quality is poor',
    'Very High': 'air quality is very poor',
    Serious: 'air quality is hazardous',
  } as Record<string, string>,
  // The concern goes last, after "but" when the other hazard is fine.
  contrast: (fine: string, concern: string) => `${fine}, but ${concern}.`,
  both: (first: string, second: string) => `${first} and ${second}.`,
  single: (phrase: string) => `${phrase}.`,
};

// The warning chip on the Environmental Index card: the risk in a few
// words, keyed by each hazard's own level name. The lowest level has no
// entry (no chip at Environmental Index 1). Health wording: needs a
// public-health review before release.
export const ENVI_WARNING_COPY: Record<HazardKind, Record<string, string>> = {
  heat: {
    Caution: 'Tiredness possible',
    'Extreme Caution': 'Heat exhaustion possible',
    Danger: 'Heat stroke possible',
    'Extreme Danger': 'Heat stroke likely',
  },
  aqhi: {
    Moderate: 'Mild risk',
    High: 'Risk for sensitive groups',
    'Very High': 'Risk for everyone',
    Serious: 'Serious risk',
  },
};

// Each action keyword: `label` under its icon on the card (at most
// ENVI_KEYWORD_LIMITS.maxTileWords words, held there by tests), `sentence`
// as the detail sheet's full advice — always spoken to the phone's owner,
// wherever they are (at Mum's home too). Which actions show when is in
// config/enviKeywords.ts. Health advice: needs a public-health review
// before release.
export const ENVI_ACTION_COPY: Record<
  EnviActionId,
  { label: string; sentence: string }
> = {
  drinkWater: {
    label: 'Drink water',
    sentence: 'Drink water regularly, before you feel thirsty.',
  },
  carryWater: { label: 'Carry water', sentence: 'Take water with you and sip it on the way.' },
  restInShade: {
    label: 'Rest in shade',
    sentence: "Take breaks in the shade if you're active outdoors.",
  },
  waitInShade: {
    label: 'Wait in shade',
    sentence: 'Wait for your bus or ride in the shade, out of the sun.',
  },
  moveToShade: { label: 'Move to shade', sentence: 'Get out of the sun and into the shade now.' },
  avoidMidday: {
    label: 'Avoid midday',
    sentence: 'Keep outdoor activity to early morning or evening, away from the hottest hours.',
  },
  avoidMiddayOutings: {
    label: 'Avoid midday outings',
    sentence: 'If you need to go out, go in the early morning or evening, not the hottest hours.',
  },
  stayCool: {
    label: 'Stay cool',
    sentence: 'Stay somewhere cool, such as an air-conditioned room.',
  },
  keepRoomsCool: {
    label: 'Keep rooms cool',
    sentence: 'Keep the room cool: draw the curtains against the sun, and use a fan or air-con.',
  },
  airConOn: {
    label: 'Use air-con',
    sentence: 'Use air conditioning to keep cool indoors.',
  },
  slowDown: {
    label: 'Slow down',
    sentence: 'Take it slower and cut down on effort until you are somewhere cooler.',
  },
  stopActivity: {
    label: 'Stop activity',
    sentence: 'Stop exercise or heavy work now and rest somewhere cool.',
  },
  restIfUnwell: {
    label: 'Rest if unwell',
    sentence: 'If you feel dizzy, sick or very tired, stop and rest somewhere cool.',
  },
  stayIndoors: {
    label: 'Stay indoors',
    sentence: 'Stay indoors as much as you can.',
  },
  waitIndoors: {
    label: 'Wait indoors',
    sentence: 'Wait indoors, such as in a station or shop, rather than out in the heat.',
  },
  goIndoors: {
    label: 'Go indoors',
    sentence: 'Go indoors to somewhere air-conditioned, with the windows closed.',
  },
  goIndoorsNow: {
    label: 'Go indoors now',
    sentence: 'Go indoors now and stay there until conditions improve.',
  },
  goIndoorsSoon: {
    label: 'Go indoors soon',
    sentence: 'These conditions are riskier for you outdoors, so head indoors soon.',
  },
  headIndoors: {
    label: 'Head indoors',
    sentence: 'Go indoors as soon as you reach where you are going.',
  },
  headIndoorsSooner: {
    label: 'Head indoors sooner',
    sentence: 'Spend less time out, and head indoors sooner than you planned.',
  },
  lessExertion: {
    label: 'Less exertion',
    sentence: 'Cut down on strenuous activity outdoors.',
  },
  avoidExertion: {
    label: 'Avoid exertion',
    sentence: 'Avoid strenuous activity, indoors or out.',
  },
  exerciseIndoors: { label: 'Exercise indoors', sentence: 'Exercise indoors today, not outside.' },
  avoidBusyRoads: {
    label: 'Avoid busy roads',
    sentence: 'Keep away from busy roads, where traffic pollution is highest.',
  },
  avoidRoadsideWaits: {
    label: 'Avoid roadside waits',
    sentence: 'Wait for transport away from the roadside where you can, such as inside a station.',
  },
  lessTimeOutside: {
    label: 'Less time outside',
    sentence: 'Cut down the time you spend outdoors.',
  },
  fewerOutings: {
    label: 'Fewer outings',
    sentence: 'Go out less today, and put off trips that can wait.',
  },
  watchSymptoms: {
    label: 'Watch symptoms',
    sentence: 'If you have a heart or lung condition, ease off outdoors when you notice symptoms.',
  },
  windowsClosed: {
    label: 'Windows closed',
    sentence: 'Keep windows closed to keep polluted air out.',
  },
  windowsUp: { label: 'Windows up', sentence: 'In a car, taxi or minibus, keep the windows closed.' },
  // "Windows up, air-con on" in the design draft — four words, one over the
  // tile limit.
  airConWindowsUp: {
    label: 'Air-con, windows up',
    sentence: 'In a vehicle, keep the windows closed and the air-con on.',
  },
  // Heat and poor air indoors: what "keep rooms cool" (curtains, a fan)
  // becomes when the windows must stay shut — config/enviKeywords.ts →
  // ENVI_CONFLICTS. "Use air-con, windows closed" — one word over the limit.
  airConWindowsClosed: {
    label: 'Air-con, windows closed',
    sentence: 'Keep cool with air-con rather than open windows, so polluted air stays out.',
  },
  carryInhaler: {
    label: 'Carry inhaler',
    sentence: 'Keep your reliever inhaler with you, and follow your asthma plan if symptoms start.',
  },
  drinkBeforeThirsty: {
    label: 'Drink before thirsty',
    sentence: "Drink water regularly; don't wait until you feel thirsty.",
  },
  // A child who owns the phone, outdoors in the heat. "Rest in the shade
  // often" — two words over the limit.
  shadeBreaksOften: {
    label: 'Shade breaks often',
    sentence: 'Stop for a rest in the shade often, drink water, and tell an adult if you feel unwell.',
  },
  enjoyOutdoors: {
    label: 'Enjoy outdoors',
    sentence: 'A good time to be outdoors.',
  },
};

// Personal advice around the card's keywords — always for the phone's
// owner. Users see what the advice is based on, never how the index itself
// is worked out.
export const ENVI_FOR_YOU_COPY = {
  // The card's line, e.g. "For you: Older adult · Asthma · Outdoors now"
  // (parts already joined by forYouLineFor).
  line: (parts: readonly string[]) => `For you: ${parts.join(' · ')}`,
  // Where the owner is, when the app can tell.
  where: {
    indoors: 'Indoors now',
    outdoors: 'Outdoors now',
    transit: 'On the move',
  } as Record<KnownLocationContext, string>,
  hint: 'Opens where you are now and your details',
  // Top of the recommendations sheet: "Based on: Older adult · Outdoors now".
  basedOn: (parts: readonly string[]) => `Based on: ${parts.join(' · ')}`,
  // Bottom of the recommendations sheet, one quiet line each — the only
  // places they are said; never a pop-up.
  trackingHint: 'Turn on location tracking for advice that fits where you are.',
  ageHint: 'Add your age for advice that fits you.',
};

// The one-tap correction sheet the "For you" line opens.
export const LOCATION_CONTEXT_SHEET_COPY = {
  changeDetails: 'Change your details',
  title: 'Where are you now?',
  options: {
    indoors: 'Indoors',
    outdoors: 'Outdoors',
    transit: 'On the move',
  } as Record<KnownLocationContext, string>,
  // Under the options: where the current answer came from.
  status: {
    tracking: 'From your recent locations.',
    override: 'Set by you. Lasts until you leave this spot or midnight.',
    none: "We can't tell right now, so the advice is general.",
  } as Record<LocationContextSource, string>,
  backToAutomatic: 'Back to automatic',
  savePlace: 'Save this place as indoors',
};

// Labels of Home's side bar blocks — full words, never "Air" or "RH".
export const HOME_INFO_BAR_COPY = {
  heat: 'Heat index',
  aqhi: 'AQHI',
  temperature: 'Temp',
  humidity: 'Humidity',
  unavailable: '--',
  expandLabel: 'Show current readings',
  collapseLabel: 'Hide current readings',
  // Screen reader: "Heat index 34°, opens the forecast".
  blockHint: 'Opens the forecast',
};

// The map: layer picker, return chip, tapped-point card and controls. The
// layer names are the same words as Home's card and side bar.
export const MAP_LAYER_COPY = {
  layerNames: {
    envi: ENVI_COPY.title,
    heat: HOME_INFO_BAR_COPY.heat,
    aqhi: HOME_INFO_BAR_COPY.aqhi,
  } as Record<MapLayer, string>,
  // Picker group holding the two hazard layers.
  detailsGroup: 'View details',
  // Under a layer with no data source (AQHI without PRAISE).
  noData: 'Not available right now',
  // "Heat index · ← Environmental Index"
  returnChip: (layerName: string) => `${layerName} · ← ${ENVI_COPY.title}`,
  // Tapped point's card on the index layer.
  pointDetails: 'Details',
  pointHideDetails: 'Hide details',
  opacityLabel: (percent: number) => `Layer opacity: ${percent}%`,
  playForecast: 'Play Forecast',
  loadingForecast: 'Loading forecast…',
  stopForecast: 'Stop',
  // Screen-reader labels of the map's buttons.
  pickerButtonLabel: 'Choose map layer',
  layerOptionLabel: (layerName: string) => `Show ${layerName} on the map`,
  returnChipLabel: `Back to ${ENVI_COPY.title}`,
  pointDetailsLabel: 'Show heat index, AQHI, temperature and humidity here',
  pointHideDetailsLabel: 'Hide heat index, AQHI, temperature and humidity',
  pointLevelLabel: (level: number, name: string) => `${ENVI_COPY.title} here: ${level}, ${name}`,
  pointUnavailableLabel: `${ENVI_COPY.title} here: not available`,
  openFullscreenLabel: 'Open the full-screen map',
  locateLabel: 'Go to my location',
  playForecastLabel: 'Play the forecast on the map',
  stopForecastLabel: 'Stop the forecast',
  closeMapLabel: 'Close the map',
};

// The closing line of a cancelled heads-up and an all clear. A carer has
// to pass the news on, so their version says so.
export const CANCELLED_CLOSING: Voiced = {
  self: 'No special plans needed.',
  family: 'No need to change their plans.',
};
export const CLEARED_CLOSING: Voiced = {
  self: 'Normal activities can resume.',
  family: 'Let them know they can go back to normal activities.',
};

// Poor air and heat together. Not simply both lists of advice: HKO's "open
// windows and use a fan" would let polluted air in, so the combined advice
// is air-conditioning with windows shut. Risk of death is far higher when
// the two coincide (Rahman et al., 2022). Needs a public-health review.
export const DUAL_ADVICE: Voiced = {
  self: 'Stay indoors with air conditioning and windows closed, or go to a cooling centre. Drink water.',
  family: 'Call to remind them to stay indoors with air conditioning and windows closed, and to drink water.',
};

const joinHazardNames = (hazards: readonly HazardKind[], capitalised: boolean) => {
  const names = hazards.map(h => HAZARD_COPY[h].lower);
  const text = names.join(' and ');
  return capitalised ? text.charAt(0).toUpperCase() + text.slice(1) : text;
};

// Message templates. Each body here is the facts only (what, where, when);
// the composer appends the one action sentence, so a digest merging
// several parts still ends with a single action. `places` is already
// formatted ("Home, Office and School"); `level` texts look like "High (7)"
// or "Danger (41°C)"; `peak` texts like "up to Very High (10)"; `when` like
// "from about 2 pm to 6 pm tomorrow".
export const MESSAGE_COPY = {
  previewTitle: (hazard: HazardKind, level: string) =>
    `${HAZARD_COPY[hazard].name} heads-up: ${level}`,
  previewUpdateTitle: (hazard: HazardKind, level: string) =>
    `Updated heads-up: ${HAZARD_COPY[hazard].lower} ${level}`,
  previewBody: (places: string, range: string, when: string) =>
    `${places}: expected ${range} ${when}.`,
  // An update says what changed, so it doesn't read as a repeat.
  previewUpdateBody: (places: string, range: string, when: string, change: string) =>
    `${places}: now expected ${range} ${when}, ${change}.`,
  updateWorse: 'worse than the last heads-up',
  updateEarlier: 'earlier than the last heads-up',

  dualPreviewTitle: 'Heads-up: poor air quality and heat',
  dualPreviewUpdateTitle: 'Updated heads-up: poor air quality and heat',
  dualPreviewBody: (places: string, aqhiPeak: string, heatPeak: string, when: string) =>
    `${places}: air quality ${aqhiPeak} and heat index ${heatPeak} expected ${when}.`,

  breakingTitle: (hazard: HazardKind, level: string) =>
    `${HAZARD_COPY[hazard].name} now ${level}`,
  breakingBody: (places: string, level: string) => `${places}: ${level} now.`,
  escalationTitle: (hazard: HazardKind, level: string) =>
    `${HAZARD_COPY[hazard].name} up to ${level}`,
  escalationBody: (places: string, level: string) =>
    `${places}: now ${level}, worse than the earlier alert.`,

  dualLiveTitle: 'Poor air quality and heat now',
  dualLiveBody: (places: string, aqhiLevel: string, heatLevel: string) =>
    `${places}: air quality ${aqhiLevel}, heat index ${heatLevel}.`,

  cancelledTitle: (hazards: readonly HazardKind[]) =>
    `Heads-up cancelled: ${joinHazardNames(hazards, false)}`,
  // Names the new outlook, so a cancellation is believable rather than a
  // bare "never mind" (design doc: "回落至「中」").
  cancelledBody: (places: string, hazard: HazardKind, day: string, peak: string) =>
    `${places}: ${HAZARD_COPY[hazard].lower} ${day} now expected to peak at ${peak}, below your alert level.`,
  cancelledGenericBody: (places: string) =>
    `${places}: the latest forecast stays below your alert level.`,

  clearedTitle: (hazards: readonly HazardKind[]) =>
    `All clear: ${joinHazardNames(hazards, false)}`,
  clearedBody: (places: string, level: string) => `${places}: back to ${level}.`,
  dualClearedBody: (places: string, aqhiLevel: string, heatLevel: string) =>
    `${places}: air quality back to ${aqhiLevel}, heat index back to ${heatLevel}.`,
  // Stands in for a level when the latest reading is unavailable.
  belowAlertLevel: 'below your alert level',
  // A forecast's worst point: "up to Very High (10)".
  upTo: (level: string) => `up to ${level}`,

  // "Preview a notification" in the Alerts tab — clearly marked, and with no
  // numbers in it, so a sample can never be mistaken for a real reading.
  samplePrefix: 'Sample · ',
  sampleBody: (place: string, when: string) =>
    `${place}: poor air quality and a high heat index expected ${when}.`,
};

// The morning reminder about today (design doc: "今日提醒"), and the
// optional summary on days with nothing to report.
export const REMINDER_COPY = {
  title: (hazard: HazardKind, level: string) => `Today: ${HAZARD_COPY[hazard].lower} ${level}`,
  dualTitle: 'Today: poor air quality and heat',
  forecastBody: (places: string, range: string, when: string) =>
    `${places}: expected ${range} ${when}.`,
  // Design doc: "上午可正常外出，下午避免戶外運動" — say until when it is
  // still fine, not only when it isn't, so the morning can be planned.
  fineUntilBody: (places: string, startClock: string, range: string, endClock: string) =>
    `${places}: fine until about ${startClock}, then ${range} until about ${endClock}.`,
  ongoingBody: (places: string, level: string, day: number) =>
    day > 1 ? `${places}: ${level}, day ${day}.` : `${places}: ${level} now.`,
  dualBody: (places: string, aqhiLevel: string, heatLevel: string) =>
    `${places}: air quality ${aqhiLevel} and heat index ${heatLevel} today.`,
  noEventsTitle: 'No alerts today',
  noEventsBody: 'No heat or air quality alerts are expected today at your places.',
};

// Small badges on Home's hazard cards and Places' place cards (also the
// wording of Home's alert banner and the Alerts tab's active list).
export const ACTIVE_ALERT_BADGE_COPY = {
  now: 'Alert now',
  headsUp: (when: string) => `Heads-up ${when}`,
  // Place cards name the hazard, since one card shows both.
  withHazard: (hazard: HazardKind, text: string) => `${HAZARD_COPY[hazard].name}: ${text}`,
};

// The alert detail sheet (opened by tapping a notification or a badge).
export const DETAIL_COPY = {
  sheetTitle: 'Alert details',
  sentAt: (clock: string, day: string) => `Sent ${clock} ${day}`,
  missing: 'This alert is no longer available.',
  placesHeading: 'Places',
  meaningHeading: 'What this level means',
  adviceHeading: 'What to do',
  forecastHeading: (place: string) => `Forecast for ${place}`,
  sourcesHeading: 'Sources',
  sources:
    'Readings: PRAISE-HK (air quality) and the Spatial Temperature API (heat index), both from HKUST. Advice follows EPD and HKO health guidance.',
  disclaimer:
    'This app does not replace official warnings from the Hong Kong Observatory or the Environmental Protection Department.',
  helpfulQuestion: 'Was this alert helpful?',
  yes: 'Yes',
  no: 'No',
  thanks: 'Thanks — this helps tune future alerts.',
  itemNow: (level: string) => `${level} now`,
  itemExpected: (range: string, when: string) => `Expected ${range} ${when}`,
  itemCleared: (level: string) => `Back to ${level}`,
  itemClearedUnknown: 'Back below your alert level',
  itemCancelled: 'Heads-up cancelled',
};

// Official pages for the full advice.
export const OFFICIAL_LINKS: { label: string; url: string }[] = [
  { label: 'EPD: Air Quality Health Index', url: 'https://www.aqhi.gov.hk' },
  { label: 'HKO: Hot weather advice', url: 'https://www.hko.gov.hk/en/wservice/warning/coldhot.htm' },
];

// Three sentences at most, per the design doc's "learn the levels by
// using the app". AQHI wording follows EPD's health advice by risk band;
// heat uses the NWS risk text already in HEAT_INDEX_ZONES, so it isn't
// repeated here.
export const AQHI_LEVEL_MEANING: Record<string, string> = {
  Low: 'Low health risk. Normal activities are fine.',
  Moderate:
    'Moderate health risk. People with heart or lung conditions may notice symptoms and should take care outdoors.',
  High: 'High health risk. Children, older adults and people with heart or lung conditions should reduce outdoor exertion.',
  'Very High':
    'Very high health risk. Everyone should reduce outdoor exertion and time outdoors, especially near busy roads.',
  Serious:
    'Serious health risk. Everyone should reduce outdoor activity and exertion as much as possible.',
};

export const TIME_COPY = {
  today: 'today',
  tomorrow: 'tomorrow',
  yesterday: 'yesterday',
  midnight: 'midnight',
  from: (clock: string, day: string) => `from about ${clock} ${day}`,
  // "from about 2 pm to 6 pm tomorrow"
  window: (startClock: string, endClock: string, day: string) =>
    `from about ${startClock} to ${endClock} ${day}`,
  // "from about 10 pm today to 3 am tomorrow"
  windowAcrossDays: (startClock: string, startDay: string, endClock: string, endDay: string) =>
    `from about ${startClock} ${startDay} to ${endClock} ${endDay}`,
  onWeekday: (weekday: string) => `on ${weekday}`,
  weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  am: 'am',
  pm: 'pm',
};

export const PLACE_LIST_COPY = {
  and: ' and ',
  more: (count: number) => `${count} more ${count === 1 ? 'place' : 'places'}`,
};

// ---- Exposure tab: "Tomorrow" (ExposureTomorrowCard) -----------------------
// How tomorrow's expected exposure at the person's usual places and hours
// compares with their own usual. Plain words: "usual" is their own past
// days, never a health limit. The levels are always written out next to
// their colour (never colour alone). Needs a public-health review before
// release, like every advice sentence.
export const EXPOSURE_OUTLOOK_COPY = {
  // "Tomorrow, Fri 4 Dec"
  header: (dateLabel: string) => `Tomorrow, ${dateLabel}`,
  dateLabel: (weekday: string, day: number, month: string) => `${weekday} ${day} ${month}`,
  months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  // The label beside each row's range bar — always the backend's own
  // comparison with the person's usual, never moved for who they are.
  levelLabel: {
    usual: 'Usual',
    higher: 'Higher',
    much_higher: 'Much higher',
    unavailable: '--',
  } as Record<ExposureOutlookLevel, string>,
  // The same levels in a sentence ("Higher than usual").
  levelPhrase: {
    usual: 'About the same as usual',
    higher: 'Higher than usual',
    much_higher: 'Much higher than usual',
    unavailable: 'Not available right now',
  } as Record<ExposureOutlookLevel, string>,
  // Whose day the card is about: the owner's ("your") or a family member's
  // ("Mum’s"). A family member's name is whatever the user typed.
  yourPossessive: 'your',
  possessive: (name: string) => `${name}’s`,
  youAre: 'You are',
  nameIs: (name: string) => `${name} is`,
  // The verdict at the top of a ready card: how many times to watch, or
  // that there is nothing to watch (below this person's warning level).
  verdictWarn: (count: number) => `${count} ${count === 1 ? 'time' : 'times'} to watch`,
  // "More polluted air than on your usual weekdays."
  verdictWarnDetail: (whose: string, days: string) => `More polluted air than on ${whose} usual ${days}.`,
  verdictCalm: 'Nothing to watch',
  // "Nothing much higher than your usual."
  verdictCalmDetail: (compare: string, whose: string) => `Nothing ${compare} ${whose} usual.`,
  warnCompare: {
    usual: 'different from',
    higher: 'higher than',
    much_higher: 'much higher than',
  } as Record<ExposureOutlookRankedLevel, string>,
  verdictNone: 'No forecast for the usual times yet',
  // The rows that aren't warnings, in a sheet of their own.
  otherTimes: (count: number) => `Other times (${count})`,
  otherTimesTitle: 'Other times tomorrow',
  // States without rows.
  computing: 'Working out tomorrow…',
  slow: 'Taking longer than usual. Pull down to check again.',
  learning: (whose: string, daysSeen: number, daysNeeded: number, days: string) =>
    `Learning ${whose} routine: ${daysSeen} of ${daysNeeded} ${days}`,
  // The owner's days come from tracking, a family member's from imports.
  learningNoProgress: {
    self: 'Learning your routine. Keep tracking for a few more days.',
    family: (name: string) => `Learning ${name}’s routine. Import a few more of ${name}’s days.`,
  },
  stale: {
    self: 'Your routine needs updating. Keep tracking for a few days.',
    family: (name: string) => `${name}’s days are out of date. Import ${name}’s recent days.`,
  },
  unavailable: 'Tomorrow’s outlook is not available right now.',
  empty: (whose: string) => `Nothing unusual expected at ${whose} usual times`,
  // "weekdays" / "weekend days" — for counts ("4 of 6 weekdays").
  dayTypeDays: { weekday: 'weekdays', weekend: 'weekend days' } as Record<ExposureDayType, string>,
  dayTypeDaysUnknown: 'days',
  // The card's one footer line: "Compared with your usual weekdays ·
  // forecast 6:05 pm".
  footer: (whose: string, days: string, clock: string | null) =>
    `Compared with ${whose} usual ${days} · forecast${clock ? ` ${clock}` : ''}`,
  // What a screen reader says for one row (with its action on a warning).
  rowA11y: (time: string, place: string, level: string, action: string | null) =>
    `${time}, ${place}, ${level}${action ? `. ${action}` : ''}`,
  // One action per warning row, by what the person is doing then — said to
  // the owner, or as a reminder to pass on for a family member. Fits where
  // the person is (a walk, a ride, a stay indoors). Needs a public-health
  // review before release, like every advice sentence.
  action: {
    walk: {
      self: 'Take a quieter street, or go by MTR.',
      family: (name: string) => `Remind ${name} to take a quieter street, or go by MTR.`,
    },
    vehicle: {
      self: 'Keep the windows closed on this trip.',
      family: (name: string) => `Remind ${name} to keep the windows closed on this trip.`,
    },
    mtr: {
      self: 'Wear a mask on this trip.',
      family: (name: string) => `Remind ${name} to wear a mask on this trip.`,
    },
    outdoorStay: {
      self: 'Spend less time outdoors at this time.',
      family: (name: string) => `Remind ${name} to spend less time outdoors at this time.`,
    },
    indoorStay: {
      self: 'Keep the windows closed at this time.',
      family: (name: string) => `Remind ${name} to keep the windows closed at this time.`,
    },
  },
  // Added after the action for someone with asthma.
  inhaler: {
    self: 'Carry your inhaler.',
    family: (name: string) => `Make sure ${name} has an inhaler with them.`,
  },
  // ---- The item sheet (ExposureOutlookItemSheet) ----
  // Numbers, a picture and one action — no paragraphs. The bar shows the
  // usual range and tomorrow's dot; the two tiles name them.
  sheetTitle: (time: string, place: string) => `${time} · ${place}`,
  sheetUsual: 'Usual',
  sheetTomorrow: 'Tomorrow',
  // The same %AR·h unit as the day's total.
  unit: '%AR·h',
  // "1.20–1.80"
  sheetRange: (low: string, high: string) => `${low}–${high}`,
  sheetNoForecast: 'No forecast for this time yet',
  // The one small line under the tiles: "9 past weekdays · forecast 18 h ahead".
  sheetPastDays: (count: number, days: string) => `${count} past ${days}`,
  sheetLead: (hours: number) => `forecast ${hours} h ahead`,
  metaSeparator: ' · ',
  back: 'Back',
  close: 'Close',
};

// ---- Exposure warnings (push, opt-in) and "these days" on the tab --------
// Two warnings with their own words: ① tomorrow, a usual time forecast
// higher than the person's own usual; ② these days, exposure at the
// person's level on two or more days in a row (exposureLevel). Facts + one
// action, like every alert. Needs a public-health review before release.
export const EXPOSURE_WARNING_COPY = {
  // A usual time in a few words: "12NN walk", "8AM ride", "9AM at home".
  what: {
    walk: 'walk',
    vehicle: 'ride',
    mtr: 'MTR trip',
    outdoorStay: 'time outdoors',
  },
  whatIndoors: {
    Home: 'at home',
    Office: 'at the office',
    School: 'at school',
    'Other Indoor': 'indoors',
  } as Record<string, string>,
  // How much higher than usual, inside a sentence.
  compare: { higher: 'higher', much_higher: 'much higher' } as Record<string, string>,
  // ① one time: "Tomorrow: 12NN walk to watch" / "Mum tomorrow: 7AM walk to watch".
  tomorrowOneTitle: (time: string, what: string) => `Tomorrow: ${time} ${what} to watch`,
  tomorrowOneTitleFamily: (name: string, time: string, what: string) =>
    `${name} tomorrow: ${time} ${what} to watch`,
  // "Queen’s Road Central — much higher than your usual."
  tomorrowOneLine: (road: string | null, compare: string, whose: string) =>
    road ? `${road} — ${compare} than ${whose} usual.` : `${compare[0].toUpperCase()}${compare.slice(1)} than ${whose} usual.`,
  // ① several times.
  tomorrowManyTitle: (count: number, forWhom: string) => `Tomorrow: ${count} times to watch${forWhom}`,
  // "Mum · 7AM walk, Tai Po Road (higher)"
  tomorrowLine: (prefix: string, time: string, what: string, road: string | null, compare: string) =>
    `${prefix}${time} ${what}${road ? `, ${road}` : ''} (${compare})`,
  personPrefix: (name: string) => `${name} · `,
  youName: 'You',
  forWhom: (names: string[]) => (names.length ? ` for ${joinNames(names)}` : ''),
  you: 'you',
  more: (count: number) => `+${count} more`,
  tapForMore: 'Tap for what to do.',
  // ② "Mum: Moderate exposure 2 days in a row"
  recentTitle: (name: string | null, level: string, days: number) =>
    `${name ? `${name}: ` : ''}${level} exposure ${days} days in a row`,
  recentManyTitle: (names: string[]) => `High exposure these days for ${joinNames(names)}`,
  // "About 6.7 %AR an hour, like AQHI 4."
  recentLevelLine: (percentArPerHour: string, aqhi: string) =>
    `About ${percentArPerHour} %AR an hour, like AQHI ${aqhi}.`,
  // "Mum · Moderate, 2 days (like AQHI 4)"
  recentPersonLine: (prefix: string, level: string, days: number, aqhi: string) =>
    `${prefix}${level}, ${days} days (like AQHI ${aqhi})`,
  // "Most at 11AM, time outdoors."
  recentSourceLine: (time: string, what: string, road: string | null) =>
    `Most at ${time}, ${what}${road ? ` on ${road}` : ''}.`,
  // ② over several days: the usual time of day instead of "this time".
  recentAction: {
    walk: {
      self: (time: string) => `Around ${time}, take a quieter street or go by MTR.`,
      family: (name: string, time: string) => `Remind ${name} to take a quieter street or go by MTR around ${time}.`,
    },
    vehicle: {
      self: (time: string) => `Keep the windows closed on the ${time} ride.`,
      family: (name: string, time: string) => `Remind ${name} to keep the windows closed on the ${time} ride.`,
    },
    mtr: {
      self: (time: string) => `Wear a mask on the ${time} MTR trip.`,
      family: (name: string, time: string) => `Remind ${name} to wear a mask on the ${time} MTR trip.`,
    },
    outdoorStay: {
      self: (time: string) => `Spend less time outdoors around ${time}.`,
      family: (name: string, time: string) => `Remind ${name} to spend less time outdoors around ${time}.`,
    },
    indoorStay: {
      self: (time: string) => `Keep the windows closed around ${time}.`,
      family: (name: string, time: string) => `Remind ${name} to keep the windows closed around ${time}.`,
    },
  },
  // ① + ② in one message: these days lead, tomorrow is one line.
  mergedTomorrowLine: (count: number, forWhom: string) =>
    `Tomorrow: ${count} ${count === 1 ? 'time' : 'times'} to watch${forWhom}.`,
  // ---- The morning update (07:30) ----
  // "Today: 12NN walk still to watch" (told last night) / "… to watch" (new).
  morningOneTitle: (time: string, what: string, still: boolean) =>
    `Today: ${time} ${what} ${still ? 'still ' : ''}to watch`,
  morningOneTitleFamily: (name: string, time: string, what: string, still: boolean) =>
    `${name} today: ${time} ${what} ${still ? 'still ' : ''}to watch`,
  morningManyTitle: (count: number, forWhom: string) => `Today: ${count} times to watch${forWhom}`,
  morningEasedTitle: 'Today: back to usual',
  // "The 12NN walk", "Mum’s 7AM walk"
  easedOwn: (time: string, what: string) => `the ${time} ${what}`,
  easedFamily: (name: string, time: string, what: string) => `${name}’s ${time} ${what}`,
  easedSameFamily: (time: string, what: string) => `${time} ${what}`,
  easedBody: (names: string, many: boolean) =>
    `${names} ${many ? 'are' : 'is'} no longer expected higher. No need to change plans.`,
  easedAllBody: (count: number) => `All ${count} times from last night are back to usual. No need to change plans.`,
  // In a message that still has times to watch.
  easedLine: (names: string) => `Back to usual: ${names}.`,
  // The tab's own "these days" banner and the day's level chip.
  bannerTitle: (level: string, days: number) => `${level} ${days} days in a row`,
  dayLevelA11y: (level: string, aqhi: string) => `${level}, like AQHI ${aqhi}`,
  // Consent: the warnings are only sent once the user turns them on.
  consentTitle: 'Get these warnings as notifications?',
  consentBody: 'Only when there’s something to do, at your evening heads-up time.',
  consentYes: 'Turn on',
  consentNo: 'Not now',
  settingLabel: 'Exposure warnings',
  settingDescription:
    'Tomorrow’s times to watch and days in a row of high exposure, for you and your family. At the evening heads-up time, with a morning update when something has changed.',
  // Each person's own switch, on their profile.
  personSwitchLabel: (name: string | null) => (name ? `Warnings for ${name}` : 'Warnings for you'),
  personSwitchDescription: 'Tomorrow’s times to watch and days in a row of high exposure.',
  allOff: 'Exposure warnings are off.',
  allOffAction: 'Turn on',
};

// "you", "you and Mum", "you, Mum and Dad".
function joinNames(names: string[]): string {
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

// The development-only "Tomorrow" preview (App settings → testing).
export const EXPOSURE_OUTLOOK_PREVIEW_COPY = {
  button: 'Preview Exposure Tomorrow',
  title: 'Tomorrow preview',
  banner: 'Sample outlooks — development preview only. Tap a row as you would on the Exposure tab.',
  back: 'Back',
  // The live check at the top: the real backend's answer for any pid
  // (e.g. "synthetic", or an imported device's pid), drawn on the real
  // card for the owner's About you answers.
  liveTitle: 'Live from the backend',
  liveNote: 'Asks the exposure backend for tomorrow’s outlook of the pid below. The Exposure tab always uses this phone’s own pid.',
  pidLabel: 'pid',
  check: 'Check now',
  // A one-line readout of the raw answer, for debugging.
  liveStatus: (status: string, rows: number, asOf: string | null) =>
    `status: ${status} · ${rows} ${rows === 1 ? 'row' : 'rows'}${asOf ? ` · routine as of ${asOf}` : ''}`,
  liveLoading: 'status: asking…',
  liveUnavailable: 'status: no answer (backend not set, or the call failed)',
  samplesTitle: 'Samples',
};
