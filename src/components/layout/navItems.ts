import {
  Activity,
  Bell,
  CalendarDays,
  Clock,
  Heart,
  Home,
  Images,
  Map,
  Settings,
  ShieldCheck,
  Sparkles,
  type LucideIcon
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  superuserOnly?: boolean;
  end?: boolean;
}

export const primaryNav: NavItem[] = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/map', label: 'Our Map', shortLabel: 'Map', icon: Map },
  { to: '/calendar', label: 'Our Calendar', shortLabel: 'Calendar', icon: CalendarDays },
  { to: '/memories', label: 'Memories', icon: Images },
  { to: '/settings', label: 'Settings', icon: Settings }
];

export const secondaryNav: NavItem[] = [
  { to: '/upcoming', label: 'Upcoming Dates', icon: Clock },
  { to: '/dreams', label: 'Dream Destinations', icon: Sparkles },
  { to: '/favorites', label: 'Favorites', icon: Heart },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/activity', label: 'Activity', icon: Activity },
  { to: '/security', label: 'Security', icon: ShieldCheck, superuserOnly: true }
];

export const allNav: NavItem[] = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/map', label: 'Our Map', shortLabel: 'Map', icon: Map },
  { to: '/calendar', label: 'Our Calendar', shortLabel: 'Calendar', icon: CalendarDays },
  { to: '/upcoming', label: 'Upcoming Dates', icon: Clock },
  { to: '/dreams', label: 'Dream Destinations', icon: Sparkles },
  { to: '/memories', label: 'Memories', icon: Images },
  { to: '/favorites', label: 'Favorites', icon: Heart },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/activity', label: 'Activity', icon: Activity },
  { to: '/security', label: 'Security', icon: ShieldCheck, superuserOnly: true },
  { to: '/settings', label: 'Settings', icon: Settings }
];
