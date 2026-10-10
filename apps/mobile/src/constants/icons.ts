import type { LucideIcon } from "lucide-react-native";
import {
  Briefcase,
  Calendar,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Home,
  LayoutGrid,
  ListChecks,
  MessageCircle,
  Palmtree,
  Trophy,
  Truck,
} from "lucide-react-native";

export type AppIconComponent = LucideIcon;

/** Bottom tab bar icons (SVG — no font loading required). */
export const TAB_ICONS = {
  HomeTab: Home,
  ShiftsTab: Calendar,
  OpenTab: Briefcase,
  MessagesTab: MessageCircle,
  MoreTab: LayoutGrid,
} as const satisfies Record<string, LucideIcon>;

export const HOME_ACTION_ICONS = {
  dispatch: Truck,
  teamSchedule: CalendarDays,
  openShifts: CalendarPlus,
  messages: MessageCircle,
  timecard: Clock,
  tasks: ListChecks,
  inspections: ClipboardCheck,
  leave: Palmtree,
} as const satisfies Record<string, LucideIcon>;

export const MORE_MENU_ICONS = {
  timecard: Clock,
  leave: Palmtree,
  availability: CalendarClock,
  onboarding: ClipboardList,
  tasks: ListChecks,
  inspections: ClipboardCheck,
  performance: Trophy,
} as const satisfies Record<string, LucideIcon>;

export const CHEVRON_ICON = ChevronRight;

export const TAB_ICON_SIZE = 24;
export const CARD_ICON_SIZE = 23;
export const LIST_ICON_SIZE = 22;
export const ICON_STROKE_WIDTH = 2;
