"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney, formatNumber } from "@/lib/utils";

type Point = { date: string; value: number | null };
type Props = { data: Point[]; label: string; color?: 1 | 2 | 3; currency?: string | null; prefix?: string };

const short = (d: string) => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d));
const fmt = (v: number, currency?: string | null) => (currency ? formatMoney(v, currency) : formatNumber(v));

function Tip({ active, payload, label, name, currency, prefix, color }: { active?: boolean; payload?: readonly { value?: unknown }[]; label?: unknown; name: string; currency?: string | null; prefix?: string; color: string }) {
  const v = payload?.[0]?.value;
  if (!active || typeof v !== "number") return null;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-[13px] shadow-md">
      <p className="text-muted-foreground">{prefix}{short(String(label))}</p>
      <p className="mt-0.5 flex items-center gap-2 font-medium"><span className="h-0.5 w-3 rounded" style={{ background: color }} />{fmt(v, currency)} <span className="font-normal text-muted-foreground">{name}</span></p>
    </div>
  );
}

/** Los mismos datos en tabla, para quien no pueda leer el gráfico. */
const DataTable = ({ data, label, currency }: Props) => (
  <details className="px-5 pb-4 text-[13px] text-muted-foreground"><summary>Ver datos en tabla</summary>
    <div className="mt-2 max-h-56 overflow-y-auto"><table className="w-full"><thead><tr><th scope="col" className="py-1 text-left font-medium">Fecha</th><th scope="col" className="py-1 text-right font-medium">{label}</th></tr></thead>
      <tbody>{data.map((d) => <tr key={d.date} className="border-t"><td className="py-1">{short(d.date)}</td><td className="tabular py-1 text-right">{d.value === null ? "—" : fmt(d.value, currency)}</td></tr>)}</tbody></table></div>
  </details>
);
const axis = { tickLine: false, axisLine: false, tick: { fill: "var(--muted-foreground)", fontSize: 12 } } as const;

export function TrendChart(p: Props) {
  const c = `var(--series-${p.color ?? 1})`;
  return (
    <>
      <div className="h-64 px-2 pt-4" role="img" aria-label={`Evolución de ${p.label}`}>
        <ResponsiveContainer>
          <AreaChart data={p.data} margin={{ left: 0, right: 12, top: 6, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="date" tickFormatter={short} minTickGap={40} {...axis} />
            <YAxis width={52} allowDecimals={!!p.currency} tickFormatter={(v: number) => formatNumber(v)} {...axis} />
            <Tooltip cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }} content={(t) => <Tip active={t.active} payload={t.payload} label={t.label} name={p.label} currency={p.currency} prefix={p.prefix} color={c} />} />
            <Area type="linear" dataKey="value" stroke={c} strokeWidth={2} fill={c} fillOpacity={0.1} activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }} animationDuration={400} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <DataTable {...p} />
    </>
  );
}
export function CountBars(p: Props) {
  const c = `var(--series-${p.color ?? 1})`;
  return (
    <>
      <div className="h-64 px-2 pt-4" role="img" aria-label={p.label}>
        <ResponsiveContainer>
          <BarChart data={p.data} margin={{ left: 0, right: 12, top: 6, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="date" tickFormatter={short} minTickGap={24} {...axis} />
            <YAxis width={36} allowDecimals={false} {...axis} />
            <Tooltip cursor={{ fill: "var(--muted)" }} content={(t) => <Tip active={t.active} payload={t.payload} label={t.label} name={p.label} prefix={p.prefix} color={c} />} />
            <Bar dataKey="value" fill={c} radius={[4, 4, 0, 0]} maxBarSize={24} animationDuration={400} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable {...p} />
    </>
  );
}
