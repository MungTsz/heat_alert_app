import {
  ExposureIngestFeature,
  ExposureIngestResult,
  ExposureReport,
} from '../../types/exposure';
import {
  ExposureDayType,
  ExposureOutlook,
  ExposureRoutine,
} from '../../types/exposureOutlook';

export interface ExposureDataProvider {
  ingest: (pid: string, features: ExposureIngestFeature[]) => Promise<ExposureIngestResult>;
  // Raw GPX file text, uploaded as-is — the backend parses the <trkpt>s.
  ingestGpx: (pid: string, gpxText: string) => Promise<ExposureIngestResult>;
  getHourlyReport: (pid: string) => Promise<ExposureReport>;
  // Removes one HK-local day (YYYY-MM-DD) of the pid's data so it can be
  // imported again from scratch.
  deleteDay: (pid: string, dateKey: string) => Promise<void>;
  // The person's usual places and hours for the day type of `asOf`
  // (YYYY-MM-DD), learned by the backend from their own tracked days.
  getRoutine: (pid: string, asOf: string, dayType?: ExposureDayType) => Promise<ExposureRoutine>;
  // One day's (YYYY-MM-DD) expected exposure at those places and hours vs
  // the person's usual. Levels are for a general adult — the app shifts
  // them per person (utils/exposureOutlookLevel).
  getOutlook: (pid: string, dateKey: string) => Promise<ExposureOutlook>;
}

export type { ExposureIngestFeature, ExposureIngestResult, ExposureReport };
export type { ExposureDayType, ExposureOutlook, ExposureRoutine };
