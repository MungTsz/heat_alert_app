// src/utils/exposureOutlookPolling.ts
import { ExposureOutlookStatus } from '../types/exposureOutlook';

// The polling loop behind useExposureOutlook, kept free of React so the
// stop rules are unit-tested: fetch; hand every answer to onResult; stop as
// soon as the status is anything but "computing" (ready, learning, stale,
// error all settle it), after maxAttempts fetches in all, or once
// isCancelled() says the screen has gone (checked after every await, so no
// fetch starts and no result lands after leaving the tab). A thrown fetch
// error propagates to the caller.

export type OutlookPollOutcome = 'settled' | 'gaveUp' | 'cancelled';

export type OutlookPollOptions<T extends { status: ExposureOutlookStatus }> = {
  fetchOnce: () => Promise<T>;
  onResult: (result: T) => void;
  isCancelled: () => boolean;
  // Resolves after ms (or early, when the caller cancels).
  wait: (ms: number) => Promise<void>;
  intervalMs: number;
  maxAttempts: number;
};

export const pollWhileComputing = async <T extends { status: ExposureOutlookStatus }>({
  fetchOnce,
  onResult,
  isCancelled,
  wait,
  intervalMs,
  maxAttempts,
}: OutlookPollOptions<T>): Promise<OutlookPollOutcome> => {
  for (let attempt = 1; ; attempt++) {
    if (isCancelled()) return 'cancelled';
    const result = await fetchOnce();
    if (isCancelled()) return 'cancelled';
    onResult(result);
    if (result.status !== 'computing') return 'settled';
    if (attempt >= maxAttempts) return 'gaveUp';
    await wait(intervalMs);
  }
};
