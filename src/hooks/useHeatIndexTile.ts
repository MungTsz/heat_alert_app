// src/hooks/useHeatIndexTile.ts
import { useEffect, useState } from 'react';
import { Region } from 'react-native-maps';
import {
  clipToDataFootprint,
  currentDataHour,
} from '../services/spatialTempApi';
import { fetchShadedHeatIndexTile } from '../services/heatShadowApi';
import { MapTile } from '../types/mapSettings';
import { regionToBounds } from '../utils/mapRegion';

// Heat index counterpart of usePraiseAqhiTile — same shape, same per-region
// fetching — so MapScreen drives both hazard layers identically. The PNG is
// the shade-adjusted heat index rendered by the Heat Shadow API, so the map
// shows exactly the field the point values come from. The box is trimmed to
// the Spatial Temperature API's footprint first: the Heat Shadow API takes
// its heat index from there, and outside it there is nothing to draw.
export const useHeatIndexTile = (region: Region, active: boolean) => {
  const [tile, setTile] = useState<MapTile | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!active) {
      setTile(null);
      return;
    }

    let cancelled = false;
    setLoading(true);

    clipToDataFootprint('heat-index', regionToBounds(region))
      .then(bounds =>
        // A view entirely outside the data area simply has no tile; one the
        // server finds too large (no coarse shade layers) fails like any
        // other error below — no overlay, never the unshaded map instead.
        bounds ? fetchShadedHeatIndexTile(currentDataHour(), bounds) : null,
      )
      .then(data => {
        if (!cancelled) {
          setTile(data && { uri: data.uri, bounds: data.bounds });
        }
      })
      .catch(err => {
        console.log('Heat index tile fetch error:', err);
        if (!cancelled) setTile(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    active,
    region.latitude,
    region.longitude,
    region.latitudeDelta,
    region.longitudeDelta,
  ]);

  return { tile, loading };
};
