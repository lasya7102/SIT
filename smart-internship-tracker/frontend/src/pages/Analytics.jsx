import { Link } from 'react-router-dom';
import { AlertCircle, BarChart3, FileText, Briefcase, Sparkles, Bookmark, Send } from 'lucide-react';
import { useAnalytics } from '../components/analytics/useAnalytics';
import StatTile from '../components/analytics/StatTile';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import Skeleton from '../components/ui/Skeleton';
import { HBarChart, VBarChart, MonthlyChart } from '../components/analytics/charts';
import { STATUS_META } from '../utils-status';

const STATUS_COLOR = { SELECTED: 'var(--success)', REJECTED: 'var(--danger)', SAVED: 'var(--muted)' };
const BAND_LABEL = [['75-100', '75-100%'], ['50-74', '50-74%'], ['25-49', '25-49%'], ['1-24', '1-24%'], ['0', '0%'], ['unknown', 'Unknown']];
const BAND_COLOR = { '75-100': 'var(--success)', '50-74': 'var(--brand)', '25-49': 'var(--warning)', '1-24': 'var(--muted)', 0: 'var(--muted)', unknown: 'var(--border)' };

export default function Analytics() {
  const { data, error, loading } = useAnalytics();

  if (loading) return <div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>;
  if (error) return <EmptyState icon={AlertCircle} title="Could not load analytics" description={error} />;

  const { summary } = data;
  const statusData = data.statusDistribution.map((s) => ({ label: STATUS_META[s.status].label, value: s.count, color: STATUS_COLOR[s.status] }));
  const hasApplications = data.statusDistribution.some((s) => s.count > 0);
  const hasActivity = data.monthlyActivity.some((m) => m.applications > 0 || m.updates > 0);
  const demand = data.demandedSkills.skills.map((s) => ({ label: s.skill, value: s.count }));
  const skillData = data.skillDistribution.map((c) => ({ label: c.category, value: c.count }));
  const matchData = data.matchDistribution ? BAND_LABEL.map(([k, label]) => ({ label, value: data.matchDistribution[k], color: BAND_COLOR[k] })) : [];
  const hasMatches = matchData.some((m) => m.value > 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-text">Analytics</h2>
        <p className="mt-1 text-sm text-muted">Every number here is computed from the internships in the database and your own activity.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={Briefcase} label="Available internships" value={summary.available} hint="Active listings" to="/internships" />
        <StatTile icon={Sparkles} label="Recommended" value={summary.recommended} hint={data.hasResume ? `${data.recommendedThreshold}%+ skill match` : 'Upload a resume to see this'} to="/recommended" />
        <StatTile icon={Bookmark} label="Saved" value={summary.saved} to="/management?status=SAVED" />
        <StatTile icon={Send} label="Applied" value={summary.applied} hint="All stages after saving" to="/management" />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {['APPLIED', 'OA_PENDING', 'SHORTLISTED', 'INTERVIEW', 'SELECTED', 'REJECTED'].map((s) => (
          <Link key={s} to={`/management?status=${s}`} className="rounded-xl border border-border bg-surface p-3 transition-colors hover:border-brand/50">
            <span className="block text-xl font-bold text-text">{summary.counts[s]}</span>
            <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_META[s].badge}`}>{STATUS_META[s].label}</span>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Application status distribution" subtitle="Saved internships and each stage">
          {hasApplications ? <HBarChart data={statusData} title="Applications" unit="internships" /> : <EmptyState compact icon={BarChart3} title="No applications yet" description="Save or apply to internships and the distribution appears here." action={<Link to="/internships" className="text-sm font-medium text-brand hover:underline">Browse internships</Link>} />}
        </Card>
        <Card title="Monthly application activity" subtitle="Last 6 months (UTC): applications sent and status updates">
          {hasActivity ? <MonthlyChart data={data.monthlyActivity} /> : <EmptyState compact icon={BarChart3} title="No activity in the last 6 months" description="Marking an internship as Applied or changing its status builds this chart." />}
        </Card>
        <Card title="Most demanded skills" subtitle={`Across active internships that list skills (${data.demandedSkills.withSkills})`}>
          {demand.length ? (
            <>
              {data.demandedSkills.lowSample && <p className="mb-2 text-xs text-warning">Only a few listings state skills, so treat this as a rough guide.</p>}
              <HBarChart data={demand} title="Required by" unit="internships" labelWidth={96} />
            </>
          ) : <EmptyState compact icon={BarChart3} title="No skill data yet" description="Skills appear once internships with listed requirements are synchronized." />}
        </Card>
        <Card title="Your skill distribution" subtitle="Skills on your active resume, by category">
          {!data.hasResume
            ? <EmptyState compact icon={FileText} title="Upload your resume" description="Your skills by category show up after a resume is analysed." action={<Link to="/profile" className="text-sm font-medium text-brand hover:underline">Go to Profile</Link>} />
            : skillData.length ? <HBarChart data={skillData} title="Skills" unit="skills" labelWidth={140} /> : <EmptyState compact icon={BarChart3} title="No skills on your resume" description="Add skills manually on the Dashboard or Profile page." />}
        </Card>
        <Card title="Recommendation match distribution" subtitle="How well active internships fit your skills" className="lg:col-span-2">
          {!data.hasResume
            ? <EmptyState compact icon={FileText} title="Upload your resume" description="Match scores need your skills." />
            : hasMatches ? (
              <>
                <VBarChart data={matchData} title="Internships" />
                <p className="mt-2 text-xs text-muted">Unknown = the listing does not state required skills, so no match can be calculated.</p>
              </>
            ) : <EmptyState compact icon={Sparkles} title="Nothing to score yet" description="Match bands appear once active internships are synchronized." />}
        </Card>
      </div>
    </div>
  );
}
