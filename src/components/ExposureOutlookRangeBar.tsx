// src/components/ExposureOutlookRangeBar.tsx
import React from 'react';
import { View, StyleSheet } from 'react-native';
import {
  EXPOSURE_OUTLOOK_LEVEL_COLORS,
  EXPOSURE_OUTLOOK_UI,
} from '../config/exposureOutlookConfig';
import { ExposureOutlookLevel } from '../types/exposureOutlook';
import { RangeBarGeometry } from '../utils/exposureOutlookView';

type Props = {
  // null = no forecast: a dashed grey outline with no band or marker (the
  // row's "--" label says so in words).
  bar: RangeBarGeometry | null;
  level: ExposureOutlookLevel;
  height?: number;
  markerSize?: number;
};

// A small range bar: the person's usual p25-p75 band in neutral grey on a
// light track, and tomorrow's expected value as a round marker in the
// level's colour. Never shown without the level's text label beside it.
// Decorative for screen readers — the row's label says it in words.
const ExposureOutlookRangeBar: React.FC<Props> = ({
  bar,
  level,
  height = EXPOSURE_OUTLOOK_UI.barHeight,
  markerSize = EXPOSURE_OUTLOOK_UI.barMarkerSize,
}) => {
  if (!bar) {
    return (
      <View
        testID="outlook-bar-unavailable"
        style={[styles.dashed, { height, borderRadius: height / 2 }]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      />
    );
  }
  return (
    <View
      style={[styles.wrap, { height: markerSize }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <View style={[styles.track, { height, borderRadius: height / 2 }]}>
        <View
          style={[
            styles.band,
            {
              left: `${bar.bandStart * 100}%`,
              width: `${Math.max(0, bar.bandEnd - bar.bandStart) * 100}%`,
              borderRadius: height / 2,
            },
          ]}
        />
      </View>
      <View
        testID={`outlook-marker-${level}`}
        style={[
          styles.marker,
          {
            left: `${bar.marker * 100}%`,
            width: markerSize,
            height: markerSize,
            borderRadius: markerSize / 2,
            // Centred on its value.
            marginLeft: -markerSize / 2,
            backgroundColor: EXPOSURE_OUTLOOK_LEVEL_COLORS[level].marker,
          },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { justifyContent: 'center' },
  track: {
    backgroundColor: EXPOSURE_OUTLOOK_UI.barTrackColor,
    overflow: 'hidden',
  },
  band: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: EXPOSURE_OUTLOOK_UI.barBandColor,
  },
  marker: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: EXPOSURE_OUTLOOK_UI.barMarkerBorderColor,
  },
  dashed: {
    borderWidth: EXPOSURE_OUTLOOK_UI.barDashWidth,
    borderStyle: 'dashed',
    borderColor: EXPOSURE_OUTLOOK_LEVEL_COLORS.unavailable.marker,
  },
});

export default ExposureOutlookRangeBar;
