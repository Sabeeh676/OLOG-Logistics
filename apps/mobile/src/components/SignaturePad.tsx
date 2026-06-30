import { useMemo, useRef, useState } from "react";
import { PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors } from "@/theme";

type Point = { x: number; y: number };

type SignaturePadProps = {
  onChange: (dataUrl: string | null) => void;
  height?: number;
};

function pointsToPath(points: Point[]): string {
  if (points.length === 0) return "";
  return points
    .map((point, index) =>
      index === 0 ? `M ${point.x} ${point.y}` : `L ${point.x} ${point.y}`
    )
    .join(" ");
}

export function SignaturePad({ onChange, height = 160 }: SignaturePadProps) {
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const currentStroke = useRef<Point[]>([]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          currentStroke.current = [
            {
              x: event.nativeEvent.locationX,
              y: event.nativeEvent.locationY,
            },
          ];
          setStrokes((value) => [...value, currentStroke.current]);
        },
        onPanResponderMove: (event) => {
          currentStroke.current = [
            ...currentStroke.current,
            {
              x: event.nativeEvent.locationX,
              y: event.nativeEvent.locationY,
            },
          ];
          setStrokes((value) => [
            ...value.slice(0, -1),
            currentStroke.current,
          ]);
        },
        onPanResponderRelease: () => {
          const allStrokes = [...strokes, currentStroke.current].filter(
            (stroke) => stroke.length > 0
          );
          if (allStrokes.length === 0) {
            onChange(null);
            return;
          }
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="${height}"><rect width="100%" height="100%" fill="#ffffff"/>${allStrokes
            .map(
              (stroke) =>
                `<path d="${pointsToPath(stroke)}" stroke="#0f2744" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
            )
            .join("")}</svg>`;
          onChange(
            `data:image/svg+xml,${encodeURIComponent(svg)}`
          );
        },
      }),
    [height, onChange, strokes]
  );

  const clear = () => {
    currentStroke.current = [];
    setStrokes([]);
    onChange(null);
  };

  return (
    <View>
      <View
        style={[styles.pad, { height }]}
        {...responder.panHandlers}
      >
        <Svg width="100%" height={height}>
          {strokes.map((stroke, index) => (
            <Path
              key={`stroke-${index}`}
              d={pointsToPath(stroke)}
              stroke={colors.navy}
              strokeWidth={2}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </Svg>
      </View>
      <Pressable onPress={clear} style={styles.clear}>
        <Text style={styles.clearText}>Clear signature</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  clear: {
    marginTop: 8,
  },
  clearText: {
    color: colors.navy,
    fontWeight: "600",
    fontSize: 13,
  },
});
