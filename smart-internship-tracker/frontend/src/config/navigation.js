import { LayoutDashboard, Briefcase, Sparkles, KanbanSquare, TrendingUp, BarChart3, User } from 'lucide-react';

// Single source of truth for sidebar links and the page title shown in the top bar.
export const NAV_ITEMS = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/internships', label: 'All Internships', icon: Briefcase },
  { path: '/recommended', label: 'Recommended Internships', icon: Sparkles },
  { path: '/management', label: 'Internship Management', icon: KanbanSquare },
  { path: '/skills', label: 'Skill Analysis & Roadmap', icon: TrendingUp },
  { path: '/analytics', label: 'Analytics', icon: BarChart3 },
  { path: '/profile', label: 'Profile', icon: User },
];

export function titleForPath(pathname) {
  if (pathname.startsWith('/notifications')) return 'Notifications & Reminders';
  const match = NAV_ITEMS.find((item) => (item.path === '/' ? pathname === '/' : pathname.startsWith(item.path)));
  return match ? match.label : 'Smart Internship Tracker';
}
