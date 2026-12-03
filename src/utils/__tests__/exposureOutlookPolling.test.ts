import { pollWhileComputing } from '../exposureOutlookPolling';
import { ExposureOutlookStatus } from '../../types/exposureOutlook';

type Answer = { status: ExposureOutlookStatus };

const run = (answers: ExposureOutlookStatus[], opts: { maxAttempts?: number; cancelAfter?: number } = {}) => {
  let calls = 0;
  const results: Answer[] = [];
  const waits: number[] = [];
  const fetchOnce = jest.fn(async (): Promise<Answer> => {
    const status = answers[Math.min(calls, answers.length - 1)];
    calls++;
    return { status };
  });
  const outcome = pollWhileComputing({
    fetchOnce,
    onResult: r => results.push(r),
    isCancelled: () => opts.cancelAfter !== undefined && calls >= opts.cancelAfter,
    wait: async ms => {
      waits.push(ms);
    },
    intervalMs: 1000,
    maxAttempts: opts.maxAttempts ?? 10,
  });
  return { outcome, fetchOnce, results, waits };
};

describe('pollWhileComputing', () => {
  it.each(['ready', 'error', 'learning', 'stale'] as ExposureOutlookStatus[])(
    'stops at once on "%s"',
    async status => {
      const { outcome, fetchOnce, results, waits } = run([status]);
      await expect(outcome).resolves.toBe('settled');
      expect(fetchOnce).toHaveBeenCalledTimes(1);
      expect(results).toEqual([{ status }]);
      expect(waits).toEqual([]);
    },
  );

  it('polls while computing and stops on ready', async () => {
    const { outcome, fetchOnce, results, waits } = run(['computing', 'computing', 'ready']);
    await expect(outcome).resolves.toBe('settled');
    expect(fetchOnce).toHaveBeenCalledTimes(3);
    expect(results.map(r => r.status)).toEqual(['computing', 'computing', 'ready']);
    expect(waits).toEqual([1000, 1000]);
  });

  it('polls while computing and stops on error', async () => {
    const { outcome, fetchOnce } = run(['computing', 'error']);
    await expect(outcome).resolves.toBe('settled');
    expect(fetchOnce).toHaveBeenCalledTimes(2);
  });

  it('gives up after the maximum number of attempts', async () => {
    const { outcome, fetchOnce, waits } = run(['computing'], { maxAttempts: 4 });
    await expect(outcome).resolves.toBe('gaveUp');
    expect(fetchOnce).toHaveBeenCalledTimes(4);
    expect(waits).toHaveLength(3);
  });

  it('stops without handing on a result once cancelled (left the tab)', async () => {
    const { outcome, fetchOnce, results } = run(['computing'], { cancelAfter: 2 });
    await expect(outcome).resolves.toBe('cancelled');
    expect(fetchOnce).toHaveBeenCalledTimes(2);
    // The second answer arrived after the cancel: dropped.
    expect(results).toHaveLength(1);
  });

  it('passes a fetch error to the caller', async () => {
    await expect(
      pollWhileComputing({
        fetchOnce: () => Promise.reject(new Error('offline')),
        onResult: () => {},
        isCancelled: () => false,
        wait: async () => {},
        intervalMs: 1,
        maxAttempts: 3,
      }),
    ).rejects.toThrow('offline');
  });
});
