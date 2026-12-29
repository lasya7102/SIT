import { Link } from 'react-router-dom';
import { CalendarClock, Briefcase, Sparkles, Bookmark, Send } from 'lucide-react';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import ResumeCard from '../components/resume/ResumeCard';
import SkillsPanel from '../components/resume/SkillsPanel';
import DashboardRecommendations from '../components/recommendations/DashboardRecommendations';
import ApplicationOverview, { useApplicationStats } from '../components/applications/ApplicationOverview';
import SkillOverview from '../components/skills/SkillOverview';
import StatTile from '../components/analytics/StatTile';
import { useAnalytics } from '../components/analytics/useAnalytics';
import { formatDate } from '../utils-format';
import { useEffect, useState } from 'react';
import { reminderApi } from '../api';
import { formatDateTime } from '../utils-format';
import { EVENT_LABEL } from '../utils-events';
import { useAuth } from '../context/AuthContext';

// Resume (3), recommendations (4), application statistics and upcoming dates (5) and the skill overview (6) are real.
// The top tiles (Phase 8) come from /api/analytics; the full charts live on the Analytics page.
export default function Dashboard() {
  const { user } = useAuth();
  const stats = useApplicationStats();
  const analytics = useAnalytics();
  const summary = analytics.data?.summary;
  const [reminders, setReminders] = useState([]);
  useEffect(() => { reminderApi.list({ status: 'upcoming', limit: 5 }).then((d) => setReminders(d.items)).catch(() => {}); }, []);
  // application dates (from Internship Management) and my reminders, soonest first
  const upcoming = [
    ...(stats.data?.upcoming || []).map((e) => ({ key: `${e.applicationId}-${e.type}`, to: `/internships/${e.internshipId}`, label: `${e.title || 'Internship'}${e.company ? ` · ${e.company}` : ''}`, kind: EVENT_LABEL[e.type] || 'Event', date: e.date })),
    ...reminders.map((r) => ({ key: `r-${r._id}`, to: '/notifications?tab=reminders', label: r.title, kind: 'Reminder', date: r.dueAt })),
  ].sort((x, y) => new Date(x.date) - new Date(y.date)).slice(0, 5);
  const firstName = user?.name?.split(' ')[0] || 'there';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-text">Hello, {firstName}</h2>
        <p className="mt-1 text-sm text-muted">Here is an overview of your internship journey.</p>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile icon={Briefcase} label="Available internships" value={summary.available} to="/internships" />
          <StatTile icon={Sparkles} label="Recommended" value={summary.recommended} hint={analytics.data.hasResume ? `${analytics.data.recommendedThreshold}%+ match` : 'Upload a resume'} to="/recommended" />
          <StatTile icon={Bookmark} label="Saved" value={summary.saved} to="/management?status=SAVED" />
          <StatTile icon={Send} label="Applied" value={summary.applied} hint="See Analytics for charts" to="/analytics" />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Resume" subtitle="Your active resume" className="lg:col-span-1">
          <ResumeCard />
        </Card>

        <Card title="Application overview" subtitle="Saved, applied and in-progress" className="lg:col-span-2">
          <ApplicationOverview stats={stats} />
        </Card>
      </div>

      <Card title="Recommended internships" subtitle="Top matches for your skills" action={<Link to="/recommended" className="text-sm font-medium text-brand hover:underline">View all</Link>}>
        <DashboardRecommendations />
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Current skills" subtitle="From your active resume" className="lg:col-span-2">
          <SkillsPanel />
        </Card>
        <Card title="Upcoming events">
          {upcoming.length === 0 ? (
            <EmptyState compact icon={CalendarClock} title="Nothing scheduled" description="Assessment, assignment and interview dates and your reminders will appear here." />
          ) : (
            <ul className="space-y-3">
              {upcoming.map((e) => (
                <li key={e.key} className="text-sm">
                  <Link to={e.to} className="font-medium text-text hover:text-brand hover:underline">{e.label}</Link>
                  <p className="text-xs text-muted">{e.kind} · {formatDateTime(e.date)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Skill improvement overview" subtitle="Coverage, most demanded missing skills and roadmap progress">
        <SkillOverview />
      </Card>
    </div>
  );
}
