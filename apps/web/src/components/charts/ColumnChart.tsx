'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export type ChartDatum = { label: string; value: number };

type Props = {
  /** Accessible name for the chart, read by screen readers. */
  title: string;
  data: ChartDatum[];
  /** Formats values for axis ticks, tooltips and the text table. */
  format: (value: number) => string;
  height?: number;
};

/**
 * Responsive column chart built on recharts (blueprint §20, §25).
 * Colour comes from the surrounding text colour (`text-brand`), so it follows the design tokens in light and dark mode.
 * A visually hidden table repeats the values, so the data is available without the chart.
 */
export function ColumnChart({ title, data, format, height = 240 }: Props) {
  if (data.length === 0) {
    return <p className="text-sm text-secondary">No data for this period yet.</p>;
  }

  return (
    <figure className="space-y-2">
      <figcaption className="sr-only">{title}</figcaption>
      <div role="img" aria-label={title} className="w-full text-brand" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.12} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'currentColor' }} />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={64}
              tick={{ fontSize: 12, fill: 'currentColor' }}
              tickFormatter={(v: number) => format(v)}
            />
            <Tooltip
              cursor={{ fill: 'currentColor', fillOpacity: 0.08 }}
              formatter={(value) => format(Number(value))}
              labelStyle={{ color: 'var(--color-primary, #0f172a)' }}
            />
            <Bar dataKey="value" fill="currentColor" radius={[6, 6, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col">Value</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <td>{d.label}</td>
              <td>{format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
