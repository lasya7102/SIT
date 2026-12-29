import { Link } from 'react-router-dom';
import { MapPin, Wallet, Clock, CalendarX, ExternalLink, Building2, AlertTriangle } from 'lucide-react';
import { formatStipend, formatDate, timeAgo, MISSING, WORK_MODE_LABEL } from '../../utils-format';
import MatchMeter from '../recommendations/MatchMeter';
import MatchSkills from '../recommendations/MatchSkills';
import StatusMenu from '../applications/StatusMenu';

const MAX_SKILLS = 6;

// `match` (optional) switches the card to recommendation mode: match meter + matched/missing skills.
// Every card has the Save button + direct status menu (StatusMenu).
export default function InternshipCard({ item, match }) {
  const workMode = WORK_MODE_LABEL[item.workMode];
  const deadline = formatDate(item.deadline);
  const posted = timeAgo(item.postedAt);

  return (
    <article className="flex flex-col rounded-2xl border border-border bg-surface p-5 shadow-card transition-colors hover:border-brand/50">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <Building2 className="h-4 w-4 shrink-0" />
            <span className="truncate">{item.company}</span>
          </p>
          <h3 className="mt-1 text-base font-semibold text-text">
            <Link to={`/internships/${item._id}`} className="hover:text-brand hover:underline">{item.title}</Link>
          </h3>
        </div>
        {match && <MatchMeter match={match} className="shrink-0" />}
        {item.status === 'STALE' && (
          <span title="This listing has not appeared in the source recently" className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-2 px-2 py-1 text-xs font-medium text-warning">
            <AlertTriangle className="h-3 w-3" /> May be closed
          </span>
        )}
      </div>

      <dl className="mt-4 grid gap-2 text-sm text-text sm:grid-cols-2">
        <div className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0 text-muted" /><dt className="sr-only">Location</dt><dd className="truncate">{[item.location || 'Location not specified', workMode].filter(Boolean).join(' · ')}</dd></div>
        <div className="flex items-center gap-2"><Wallet className="h-4 w-4 shrink-0 text-muted" /><dt className="sr-only">Stipend</dt><dd>{formatStipend(item)}</dd></div>
        <div className="flex items-center gap-2"><Clock className="h-4 w-4 shrink-0 text-muted" /><dt className="sr-only">Posted</dt><dd>{posted ? `Posted ${posted}` : 'Posted date unknown'}{item.durationMonths ? ` · ${item.durationMonths} mo` : ' · Duration not specified'}</dd></div>
        <div className="flex items-center gap-2"><CalendarX className="h-4 w-4 shrink-0 text-muted" /><dt className="sr-only">Deadline</dt><dd>{deadline ? `Apply by ${deadline}` : `Deadline: ${MISSING.deadline}`}</dd></div>
      </dl>

      {match ? (
        <div className="mt-4"><MatchSkills match={match} max={6} /></div>
      ) : (
      <div className="mt-4 flex flex-wrap gap-1.5">
        {item.skills?.length ? (
          <>
            {item.skills.slice(0, MAX_SKILLS).map((s) => (
              <span key={s} className="rounded-md bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand">{s}</span>
            ))}
            {item.skills.length > MAX_SKILLS && <span className="rounded-md bg-surface-2 px-2 py-0.5 text-xs text-muted">+{item.skills.length - MAX_SKILLS}</span>}
          </>
        ) : (
          <span className="text-xs text-muted">No specific skills listed</span>
        )}
      </div>
      )}

      <div className="mt-5 flex flex-1 flex-wrap items-end justify-between gap-3 border-t border-border pt-4">
        <span className="text-xs text-muted">Source: {item.source === 'indianapi' ? 'IndianAPI' : item.source}</span>
        <div className="flex items-center gap-2">
          <StatusMenu internshipId={item._id} />
          {item.applyLink ? (
            <a href={item.applyLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover dark:text-slate-900">
              Apply <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : (
            <span className="text-xs text-muted">No apply link</span>
          )}
        </div>
      </div>
    </article>
  );
}
