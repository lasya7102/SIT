import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, FileText, Briefcase, AlertCircle, SearchX } from 'lucide-react';
import { recommendationApi } from '../../api';
import { useResume } from '../../context/ResumeContext';
import InternshipCard from '../internships/InternshipCard';
import EmptyState from '../ui/EmptyState';
import Skeleton from '../ui/Skeleton';
import Button from '../ui/Button';

// Top matches (up to 6) for the dashboard. Reloads whenever the active resume or its skills change.
export default function DashboardRecommendations() {
  const { active, loading: resumeLoading } = useResume();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const skillsKey = active ? `${active._id}:${active.skills.join('|')}` : 'none';

  useEffect(() => {
    if (resumeLoading) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    recommendationApi.list({ limit: 6, minMatch: 1 })
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [resumeLoading, skillsKey]);

  if (resumeLoading || loading) return <div className="grid gap-4 lg:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-72" />)}</div>;
  if (error) return <EmptyState compact icon={AlertCircle} title="Could not load recommendations" description={error} />;
  if (!data?.hasResume) return <EmptyState compact icon={FileText} title="Upload your resume to see matches" description="We compare your resume skills with each internship's requirements." />;

  if (data.items.length === 0) {
    const knownInternships = Object.values(data.distribution).reduce((a, b) => a + b, 0);
    if (knownInternships === 0) return <EmptyState compact icon={Briefcase} title="No internships have been synchronized yet" description="Matches appear once internships are fetched from IndianAPI." />;
    if (data.skillCount === 0) return <EmptyState compact icon={Sparkles} title="Add your skills to get matches" description="Your resume has no skills yet. Use “Edit skills” below." />;
    return <EmptyState compact icon={SearchX} title="No internships match your skills yet" description="None of the current listings share a skill with you. Browse everything, or add skills you have." action={<Link to="/recommended"><Button variant="secondary">Explore all, including low matches</Button></Link>} />;
  }

  return <div className="grid gap-4 lg:grid-cols-2">{data.items.map((item) => <InternshipCard key={item._id} item={item} match={item.match} />)}</div>;
}
