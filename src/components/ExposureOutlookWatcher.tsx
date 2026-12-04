// src/components/ExposureOutlookWatcher.tsx
import { useEffect } from 'react';
import { useExposureOutlook } from '../hooks/useExposureOutlook';
import { ExposureOutlookState } from '../types/exposureOutlook';

export type ExposureOutlookEntry = { state: ExposureOutlookState; refresh: () => void };

type Props = {
  pid: string;
  date: string;
  onChange: (pid: string, entry: ExposureOutlookEntry) => void;
};

// Draws nothing: runs one person's useExposureOutlook (fetch, poll while
// computing, stop on unmount) and hands its state up. The Exposure tab
// mounts one per person, so every chip can show tomorrow's count and the
// selected person's card reads the same answer — one request per person,
// never a second one for the card.
const ExposureOutlookWatcher = ({ pid, date, onChange }: Props): null => {
  const { state, refresh } = useExposureOutlook(date, pid);
  useEffect(() => onChange(pid, { state, refresh }), [pid, state, refresh, onChange]);
  return null;
};

export default ExposureOutlookWatcher;
