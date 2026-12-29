import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

// Horizontal bars: one per skill, length = number of ACTIVE internships that list it. Colours come from the theme
// variables so the chart follows light/dark mode.
export default function DemandChart({ skills }) {
  const data = skills.slice(0, 12);
  const height = Math.max(180, data.length * 34 + 30);
  return (
    <div role="img" aria-label={`Bar chart of the ${data.length} most demanded skills. ${data.map((d) => `${d.skill}: ${d.count}`).join(', ')}`} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 36, bottom: 4, left: 8 }}>
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis type="number" allowDecimals={false} stroke="var(--muted)" fontSize={12} />
          <YAxis type="category" dataKey="skill" width={96} stroke="var(--muted)" fontSize={12} tickLine={false} />
          <Tooltip
            cursor={{ fill: 'var(--surface-2)' }}
            contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)' }}
            formatter={(value, name, { payload }) => [`${value} internships (${payload.percent}%)`, 'Required by']}
          />
          <Bar dataKey="count" fill="var(--brand)" radius={[0, 4, 4, 0]} isAnimationActive={false}>
            <LabelList dataKey="count" position="right" fill="var(--text)" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
