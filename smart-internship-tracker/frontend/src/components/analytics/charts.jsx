import { Bar, BarChart, CartesianGrid, Cell, Legend, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

// Small chart set for the Analytics page. Colours are theme variables, so charts follow light/dark mode.
// Every chart has a text summary (aria-label) and numbers printed on the bars, so nothing depends on colour alone.
const tooltipStyle = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)' };
const describe = (data, name = 'label', value = 'value') => data.map((d) => `${d[name]}: ${d[value]}`).join(', ');

// Horizontal bars: data = [{ label, value, color? }]
export function HBarChart({ data, title, unit = 'items', labelWidth = 110 }) {
  const height = Math.max(160, data.length * 34 + 30);
  return (
    <div role="img" aria-label={`${title}. ${describe(data)}`} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 36, bottom: 4, left: 8 }}>
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis type="number" allowDecimals={false} stroke="var(--muted)" fontSize={12} />
          <YAxis type="category" dataKey="label" width={labelWidth} stroke="var(--muted)" fontSize={12} tickLine={false} />
          <Tooltip cursor={{ fill: 'var(--surface-2)' }} contentStyle={tooltipStyle} formatter={(v) => [`${v} ${unit}`, title]} />
          <Bar dataKey="value" radius={[0, 4, 4, 0]} isAnimationActive={false}>
            {data.map((d) => <Cell key={d.label} fill={d.color || 'var(--brand)'} />)}
            <LabelList dataKey="value" position="right" fill="var(--text)" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// Vertical bars for ordered bands: data = [{ label, value, color? }]
export function VBarChart({ data, title, unit = 'internships' }) {
  return (
    <div role="img" aria-label={`${title}. ${describe(data)}`} style={{ height: 240 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 16, right: 8, bottom: 4, left: -16 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" stroke="var(--muted)" fontSize={12} tickLine={false} />
          <YAxis allowDecimals={false} stroke="var(--muted)" fontSize={12} />
          <Tooltip cursor={{ fill: 'var(--surface-2)' }} contentStyle={tooltipStyle} formatter={(v) => [`${v} ${unit}`, title]} />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {data.map((d) => <Cell key={d.label} fill={d.color || 'var(--brand)'} />)}
            <LabelList dataKey="value" position="top" fill="var(--text)" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// Two series per month: applications submitted and status updates.
export function MonthlyChart({ data }) {
  const summary = data.map((d) => `${d.label}: ${d.applications} applications, ${d.updates} updates`).join('; ');
  return (
    <div role="img" aria-label={`Monthly application activity. ${summary}`} style={{ height: 260 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 16, right: 8, bottom: 4, left: -16 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" stroke="var(--muted)" fontSize={12} tickLine={false} />
          <YAxis allowDecimals={false} stroke="var(--muted)" fontSize={12} />
          <Tooltip cursor={{ fill: 'var(--surface-2)' }} contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: 12, color: 'var(--muted)' }} />
          <Bar dataKey="applications" name="Applications" fill="var(--brand)" radius={[4, 4, 0, 0]} isAnimationActive={false}><LabelList dataKey="applications" position="top" fill="var(--text)" fontSize={11} /></Bar>
          <Bar dataKey="updates" name="Status updates" fill="var(--warning)" radius={[4, 4, 0, 0]} isAnimationActive={false}><LabelList dataKey="updates" position="top" fill="var(--text)" fontSize={11} /></Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
