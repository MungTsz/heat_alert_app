// src/hooks/useExposureOutlook.ts
import { useCallback, useEffect, useRef, useState } from 'react';
import { exposureDataProvider } from '../data/exposure';
import { isExposureApiConfigured } from '../config/exposureApiConfig';
import { EXPOSURE_OUTLOOK_CONFIG } from '../config/exposureOutlookConfig';
import { ExposureOutlook, ExposureOutlookState } from '../types/exposureOutlook';
import { DEFAULT_PID } from '../utils/exposurePid';
import { pollWhileComputing } from '../utils/exposureOutlookPolling';

// The owner's outlook for one HK day (YYYY-MM-DD): fetched on mount, polled
// while the backend answers "computing" (EXPOSURE_OUTLOOK_CONFIG), and
// stopped on unmount — the Exposure tab is only mounted while it is open,
// so leaving the tab ends the polling. Without an exposure backend nothing
// is fetched and the card shows its empty state.
//
// A learning outlook without its progress asks /routine for it, so the
// card can say "4 of 6 weekdays"; if that fails the card just says it is
// learning.
const fetchOutlookWithProgress = async (date: string): Promise<ExposureOutlook> => {
  const outlook = await exposureDataProvider.getOutlook(DEFAULT_PID, date);
  if (outlook.status !== 'learning' || outlook.progress) return outlook;
  const routine = await exposureDataProvider
    .getRoutine(DEFAULT_PID, date, outlook.dayType ?? undefined)
    .catch(() => null);
  return routine?.progress ? { ...outlook, progress: routine.progress } : outlook;
};

const initialState = (): ExposureOutlookState =>
  isExposureApiConfigured() ? { phase: 'loading' } : { phase: 'unavailable' };

export const useExposureOutlook = (date: string) => {
  const [state, setState] = useState<ExposureOutlookState>(initialState);
  // Each load gets an id; a newer load (refresh, a new date) or unmount
  // bumps it, which cancels the older loop at its next step.
  const runIdRef = useRef(0);
  // The pending wait between polls, so cancelling ends it at once instead
  // of leaving a timer running after the tab has closed.
  const pendingWaitRef = useRef<{ timer: ReturnType<typeof setTimeout>; resolve: () => void } | null>(
    null,
  );

  const cancelPendingWait = useCallback(() => {
    const pending = pendingWaitRef.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingWaitRef.current = null;
    pending.resolve();
  }, []);

  const load = useCallback(async () => {
    const runId = ++runIdRef.current;
    cancelPendingWait();
    if (!isExposureApiConfigured()) {
      setState({ phase: 'unavailable' });
      return;
    }
    const isCancelled = () => runId !== runIdRef.current;
    const wait = (ms: number) =>
      new Promise<void>(resolve => {
        const timer = setTimeout(() => {
          pendingWaitRef.current = null;
          resolve();
        }, ms);
        pendingWaitRef.current = { timer, resolve };
      });
    try {
      const outcome = await pollWhileComputing({
        fetchOnce: () => fetchOutlookWithProgress(date),
        // A refresh keeps the card's current content until the new answer
        // arrives, instead of flashing back to the spinner.
        onResult: outlook => setState({ phase: 'loaded', outlook, gaveUp: false }),
        isCancelled,
        wait,
        intervalMs: EXPOSURE_OUTLOOK_CONFIG.pollIntervalMs,
        maxAttempts: EXPOSURE_OUTLOOK_CONFIG.maxPollAttempts,
      });
      if (outcome === 'gaveUp' && !isCancelled()) {
        setState(prev => (prev.phase === 'loaded' ? { ...prev, gaveUp: true } : prev));
      }
    } catch {
      // No numbers on failure — the card's empty state.
      if (!isCancelled()) setState({ phase: 'unavailable' });
    }
  }, [date, cancelPendingWait]);

  // Stops whatever load is running: its loop ends at the next step and a
  // pending wait ends now.
  const cancelRun = useCallback(() => {
    runIdRef.current++;
    cancelPendingWait();
  }, [cancelPendingWait]);

  // Unmount (leaving the Exposure tab) or a new date stops the old polling.
  useEffect(() => {
    load();
    return cancelRun;
  }, [load, cancelRun]);

  return { state, refresh: load };
};
