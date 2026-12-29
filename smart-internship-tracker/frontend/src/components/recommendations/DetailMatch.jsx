import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { recommendationApi } from '../../api';
import Card from '../ui/Card';
import MatchMeter from './MatchMeter';
import MatchSkills from './MatchSkills';

// "How do I match?" panel on the internship detail page.
export default function DetailMatch({ internshipId }) {
  const [state, setState] = useState({ loading: true, data: null });

  useEffect(() => {
    let cancelled = false;
    setState({ loading: true, data: null });
    recommendationApi.forInternship(internshipId).then((d) => !cancelled && setState({ loading: false, data: d })).catch(() => !cancelled && setState({ loading: false, data: null }));
    return () => { cancelled = true; };
  }, [internshipId]);

  if (state.loading || !state.data) return null; // the page works without it
  const { hasResume, match } = state.data;

  return (
    <Card title="How you match" subtitle="Your active resume compared with this listing">
      {!hasResume ? (
        <p className="text-sm text-muted"><Link to="/" className="font-medium text-brand hover:underline">Upload your resume</Link> to see how well your skills fit.</p>
      ) : !match.hasRequirements ? (
        <p className="text-sm text-muted">This listing does not name any skills we recognise, so a match cannot be calculated. Read the description to judge the fit.</p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-[auto_1fr]">
          <MatchMeter match={match} />
          <MatchSkills match={match} />
        </div>
      )}
    </Card>
  );
}
