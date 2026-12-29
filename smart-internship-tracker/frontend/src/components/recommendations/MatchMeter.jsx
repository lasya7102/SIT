// "40% match" with a bar. The number is always written out, so colour is never the only signal.
function band(percent) {
  if (percent >= 75) return { bar: 'bg-success', text: 'text-success', label: 'Strong match' };
  if (percent >= 40) return { bar: 'bg-brand', text: 'text-brand', label: 'Partial match' };
  return { bar: 'bg-warning', text: 'text-warning', label: 'Low match' };
}

export default function MatchMeter({ match, className = '' }) {
  if (!match?.hasRequirements) {
    return <span className={`text-xs text-muted ${className}`} title="This listing does not name any skills we recognise">Match unavailable</span>;
  }
  const b = band(match.percent);
  return (
    <div className={`w-28 ${className}`}>
      <div className="flex items-baseline justify-between">
        <span className={`text-lg font-bold leading-none ${b.text}`}>{match.percent}%</span>
        <span className="text-[11px] text-muted">match</span>
      </div>
      <div role="meter" aria-label={`${b.label}: ${match.percent} percent match, ${match.gapPercent} percent skill gap`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={match.percent} className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div className={`h-full rounded-full ${b.bar}`} style={{ width: `${match.percent}%` }} />
      </div>
      <p className="mt-1 text-[11px] text-muted">{match.gapPercent}% skill gap</p>
    </div>
  );
}
