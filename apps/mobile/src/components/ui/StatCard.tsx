import { StyleSheet, Text, View } from "react-native";
import { Card } from "@/components/ui/Card";
import { colors, spacing, typography } from "@/theme";

type StatCardProps = {
  label: string;
  value: string;
  meta?: string;
  valueColor?: string;
  accent?: "orange" | "navy";
};

export function StatCard({
  label,
  value,
  meta,
  valueColor = colors.navy,
  accent = "orange",
}: StatCardProps) {
  return (
    <Card accent={accent} style={styles.card}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, { color: valueColor }]}>{value}</Text>
      {meta ? <Text style={styles.meta}>{meta}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 0,
  },
  label: {
    ...typography.label,
    color: colors.muted,
  },
  value: {
    marginTop: spacing.sm,
    fontSize: 24,
    fontWeight: "700",
  },
  meta: {
    marginTop: spacing.xs,
    fontSize: 13,
    color: colors.muted,
  },
});
