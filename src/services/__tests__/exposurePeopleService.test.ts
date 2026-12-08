const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn((key: string) => Promise.resolve(mockStore.get(key) ?? null)),
    setItem: jest.fn((key: string, value: string) => {
      mockStore.set(key, value);
      return Promise.resolve();
    }),
    removeItem: jest.fn((key: string) => {
      mockStore.delete(key);
      return Promise.resolve();
    }),
  },
}));

import {
  createExposurePerson,
  deleteExposurePerson,
  getExposurePeople,
  forgetImportLabel,
  getImportLabels,
  rememberImportLabel,
  setExposurePersonWarnings,
  subscribeExposurePeople,
  updateExposurePerson,
} from '../exposurePeopleService';
import { EXPOSURE_PEOPLE_CONFIG } from '../../config/exposureScreenConfig';

const OLDER_ASTHMA = { ageBand: 'older' as const, hasAsthma: true };

describe('exposurePeopleService', () => {
  beforeEach(() => mockStore.clear());

  it('keeps people in the order they were added, with their answers', async () => {
    const mum = await createExposurePerson('  Mum ', OLDER_ASTHMA);
    await new Promise<void>(resolve => setTimeout(() => resolve(), 2));
    const dad = await createExposurePerson('Dad', { ageBand: 'adult', hasAsthma: false });

    const people = await getExposurePeople();
    expect(people.map(p => p.id)).toEqual([mum.id, dad.id]);
    expect(people[0]).toMatchObject({ name: 'Mum', person: OLDER_ASTHMA });
  });

  it('shows an earlier "device" as a person, with the same pid and an adult’s answers', async () => {
    mockStore.set(
      'exposure_devices',
      JSON.stringify([{ id: 'device-1-abc', name: 'Mom’s watch', createdAt: 1 }]),
    );
    expect(await getExposurePeople()).toEqual([
      { id: 'device-1-abc', name: 'Mom’s watch', createdAt: 1, person: { ageBand: null, hasAsthma: false } },
    ]);
  });

  it('changes a person’s details and tells every listener', async () => {
    const mum = await createExposurePerson('Mum', { ageBand: null, hasAsthma: false });
    const listener = jest.fn();
    const unsubscribe = subscribeExposurePeople(listener);
    await updateExposurePerson(mum.id, { name: 'Mama', person: OLDER_ASTHMA });
    unsubscribe();
    expect(listener).toHaveBeenCalled();
    expect((await getExposurePeople())[0]).toMatchObject({ id: mum.id, name: 'Mama', person: OLDER_ASTHMA });
  });

  it('keeps each person’s own warnings switch', async () => {
    const mum = await createExposurePerson('Mum', OLDER_ASTHMA);
    expect((await getExposurePeople())[0].warnings).toBeUndefined(); // absent = on
    await setExposurePersonWarnings(mum.id, false);
    expect((await getExposurePeople())[0].warnings).toBe(false);
  });

  it('removes a person with their cached days and labels', async () => {
    const mum = await createExposurePerson('Mum', OLDER_ASTHMA);
    mockStore.set(`exposure_daily_history:${mum.id}`, '{"2026-12-01":{}}');
    await rememberImportLabel(mum.id, 'Garmin');

    await deleteExposurePerson(mum.id);

    expect(await getExposurePeople()).toEqual([]);
    expect(mockStore.has(`exposure_daily_history:${mum.id}`)).toBe(false);
    expect(await getImportLabels(mum.id)).toEqual([]);
  });

  it('remembers labels most recent first, once each, capped', async () => {
    await rememberImportLabel('local-device', 'Garmin');
    await rememberImportLabel('local-device', 'Phone export');
    await rememberImportLabel('local-device', ' garmin ');
    await rememberImportLabel('local-device', '   ');
    expect(await getImportLabels('local-device')).toEqual(['garmin', 'Phone export']);
    await forgetImportLabel('local-device', 'garmin');
    expect(await getImportLabels('local-device')).toEqual(['Phone export']);

    for (let i = 0; i < EXPOSURE_PEOPLE_CONFIG.maxLabelsPerPerson + 2; i++) {
      await rememberImportLabel('local-device', `Label ${i}`);
    }
    expect(await getImportLabels('local-device')).toHaveLength(EXPOSURE_PEOPLE_CONFIG.maxLabelsPerPerson);
  });
});
