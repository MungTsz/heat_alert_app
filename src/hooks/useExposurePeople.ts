// src/hooks/useExposurePeople.ts
import { useCallback, useEffect, useState } from 'react';
import { ExposurePerson } from '../types/exposure';
import { getExposurePeople, subscribeExposurePeople } from '../services/exposurePeopleService';

// The family members on the Exposure tab, kept in step across every
// screen that shows them (the service notifies on each change).
export const useExposurePeople = () => {
  const [people, setPeople] = useState<ExposurePerson[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setPeople(await getExposurePeople());
    } catch (error) {
      console.log('Failed to load exposure people:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    return subscribeExposurePeople(() => {
      refresh();
    });
  }, [refresh]);

  return { people, loading, refresh };
};
