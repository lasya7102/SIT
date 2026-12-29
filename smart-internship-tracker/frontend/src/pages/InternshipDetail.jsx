import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, MapPin, Wallet, Clock, CalendarX, Hourglass, Building2, AlertCircle, AlertTriangle } from 'lucide-react';
import { internshipApi } from '../api';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import Skeleton from '../components/ui/Skeleton';
import Button from '../components/ui/Button';
import StatusMenu from '../components/applications/StatusMenu';
import DetailMatch from '../components/recommendations/DetailMatch';
import { formatStipend, formatDate, formatDuration, timeAgo, MISSING, WORK_MODE_LABEL } from '../utils-format';

const STATUS_NOTE = {
  STALE: 'This listing has not appeared in the source recently and may be closed.',
  EXPIRED: 'The application deadline for this listing has passed.',
  INACTIVE: 'This listing was marked as no longer available.',
};

// Long external text is rendered as plain text (React escapes it), keeping line breaks.
function TextSection({ title, text }) {
  if (!text) return null;
  return (
    <Card title={title}>
      <p className="whitespace-pre-line break-words text-sm leading-relaxed text-text">{text}</p>
    </Card>
  );
}

export default function InternshipDetail() {
  const { id } = useParams();
  const [item, setItem] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setItem(null);
    setError('');
    internshipApi.get(id).then((d) => setItem(d.internship)).catch((e) => setError(e.status === 404 ? 'This internship no longer exists.' : e.message));
  }, [id]);

  const back = (
    <Link to="/internships" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
      <ArrowLeft className="h-4 w-4" /> Back to all internships
    </Link>
  );

  if (error) return <div>{back}<Card><EmptyState icon={AlertCircle} title="Could not open this internship" description={error} /></Card></div>;
  if (!item) return <div>{back}<div className="space-y-4"><Skeleton className="h-32" /><Skeleton className="h-64" /></div></div>;

  const workMode = WORK_MODE_LABEL[item.workMode];
  const facts = [
    { icon: MapPin, label: 'Location', value: item.location || MISSING.location },
    { icon: MapPin, label: 'Work mode', value: workMode || MISSING.workMode },
    { icon: Wallet, label: 'Stipend', value: formatStipend(item) },
    { icon: Hourglass, label: 'Duration', value: formatDuration(item.durationMonths) },
    { icon: Clock, label: 'Posted', value: item.postedAt ? `${formatDate(item.postedAt)} (${timeAgo(item.postedAt)})` : 'Unknown' },
    { icon: CalendarX, label: 'Application deadline', value: formatDate(item.deadline) || MISSING.deadline },
  ];

  return (
    <div className="space-y-5">
      {back}
      {STATUS_NOTE[item.status] && (
        <div className="flex items-start gap-2 rounded-xl border border-border bg-surface-2 p-3 text-sm text-warning"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{STATUS_NOTE[item.status]}</div>
      )}
      <Card>
        <p className="flex items-center gap-1.5 text-sm text-muted"><Building2 className="h-4 w-4" />{item.company}</p>
        <h2 className="mt-1 text-2xl font-bold text-text">{item.title}</h2>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {facts.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-start gap-3">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
              <div><dt className="text-xs text-muted">{label}</dt><dd className="text-sm font-medium text-text">{value}</dd></div>
            </div>
          ))}
        </dl>
        <div className="mt-5 flex flex-wrap gap-1.5">
          {item.skills?.map((s) => <span key={s} className="rounded-md bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand">{s}</span>)}
          {!item.skills?.length && <span className="text-xs text-muted">No specific skills detected in the listing</span>}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
          {item.applyLink
            ? <a href={item.applyLink} target="_blank" rel="noopener noreferrer"><Button type="button">Apply on company site <ExternalLink className="h-4 w-4" /></Button></a>
            : <span className="text-sm text-muted">No apply link provided</span>}
          <StatusMenu internshipId={item._id} align="left" />
          <span className="text-xs text-muted">Source: {item.source === 'indianapi' ? 'IndianAPI' : item.source}{item.lastVerifiedAt ? ` · last confirmed ${timeAgo(item.lastVerifiedAt)?.toLowerCase()}` : ''}</span>
        </div>
      </Card>
      <DetailMatch internshipId={item._id} />
      <TextSection title="Description" text={item.description} />
      <TextSection title="Role and responsibilities" text={item.responsibilities} />
      <TextSection title="Education and skills" text={item.educationAndSkills} />
      <TextSection title={`About ${item.company}`} text={item.aboutCompany} />
    </div>
  );
}
