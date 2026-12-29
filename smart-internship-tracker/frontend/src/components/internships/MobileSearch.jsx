// The top-bar search is hidden on small screens, so phones get this one. Both edit ?search= in the URL.
export default function MobileSearch({ value, onSearch }) {
  return (
    <form className="md:hidden" onSubmit={(e) => { e.preventDefault(); onSearch(new FormData(e.currentTarget).get('search').trim()); }}>
      <input key={value || ''} name="search" defaultValue={value || ''} aria-label="Search internships (mobile)" placeholder="Search role, company, skill or location" className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand" />
    </form>
  );
}
