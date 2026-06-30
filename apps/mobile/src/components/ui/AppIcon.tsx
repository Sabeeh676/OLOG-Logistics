import type { LucideIcon } from "lucide-react-native";
import { ICON_STROKE_WIDTH } from "@/constants/icons";

type AppIconProps = {
  icon: LucideIcon;
  size?: number;
  color: string;
  strokeWidth?: number;
};

/** Vector icon centered inside card/list placeholders. */
export function AppIcon({
  icon: Icon,
  size = 23,
  color,
  strokeWidth = ICON_STROKE_WIDTH,
}: AppIconProps) {
  return <Icon size={size} color={color} strokeWidth={strokeWidth} />;
}
