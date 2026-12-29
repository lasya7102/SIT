import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Menu, Search } from 'lucide-react';
import { titleForPath } from '../../config/navigation';
import ThemeToggle from '../ThemeToggle';
import NotificationBell from '../NotificationBell';
import UserMenu from '../UserMenu';

// The search box only appears on the All Internships and Recommended pages. It writes ?search=... into the URL,
// and the page reads it from there (so search, filters and pagination share one source of truth).
function InternshipSearch() {
  const [params, setParams] = useSearchParams();
  const urlValue = params.get('search') || '';
  const [text, setText] = useState(urlValue);

  useEffect(() => setText(urlValue), [urlValue]); // follows "Clear all" / back button

  useEffect(() => {
    if (text === urlValue) return undefined;
    const timer = setTimeout(() => {
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        if (text.trim()) next.set('search', text.trim()); else next.delete('search');
        next.delete('page');
        return next;
      });
    }, 400); // wait until the user stops typing
    return () => clearTimeout(timer);
  }, [text, urlValue, setParams]);

  return (
    <div className="relative hidden w-72 md:block lg:w-96">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Search internships" placeholder="Search role, company, skill or location" className="w-full rounded-lg border border-border bg-surface-2 py-2 pl-9 pr-3 text-sm text-text placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand" />
    </div>
  );
}

export default function Topbar({ onMenuClick }) {
  const { pathname } = useLocation();
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-surface/90 px-4 backdrop-blur sm:px-6">
      <div className="flex items-center gap-3">
        <button onClick={onMenuClick} aria-label="Open menu" className="rounded-lg p-2 text-muted hover:bg-surface-2 lg:hidden">
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="text-lg font-semibold text-text">{titleForPath(pathname)}</h1>
      </div>
      {(pathname === '/internships' || pathname === '/recommended') && <InternshipSearch />}
      <div className="flex items-center gap-1">
        <ThemeToggle />
        <NotificationBell />
        <UserMenu />
      </div>
    </header>
  );
}
