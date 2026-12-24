const palette = ["#0d9488", "#4f46e5", "#f59e0b", "#e11d48", "#0284c7", "#7c3aed"];

function label(value) {
  return String(value || "Unknown").replaceAll("_", " ");
}

export function DonutChart({ data = [], centerLabel = "Total" }) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  let offset = 0;
  return (
    <div className="flex items-center gap-5">
      <div className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90" aria-label={`${centerLabel} distribution`} role="img">
          <circle cx="21" cy="21" r="15.9155" fill="transparent" stroke="#e2e8f0" strokeWidth="5" />
          {total > 0 && data.map((item, index) => {
            const share = (item.value / total) * 100;
            const segment = <circle key={item.label} cx="21" cy="21" r="15.9155" fill="transparent" stroke={palette[index % palette.length]} strokeWidth="5" strokeDasharray={`${share} ${100 - share}`} strokeDashoffset={-offset} />;
            offset += share;
            return segment;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold text-slate-950">{total}</span>
          <span className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{centerLabel}</span>
        </div>
      </div>
      <div className="min-w-0 space-y-2 text-xs">
        {data.length ? data.map((item, index) => (
          <div key={item.label} className="flex items-center justify-between gap-4">
            <span className="flex min-w-0 items-center gap-2 capitalize text-slate-600"><i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: palette[index % palette.length] }} />{label(item.label)}</span>
            <span className="font-semibold text-slate-900">{item.value}</span>
          </div>
        )) : <p className="text-slate-500">No data yet</p>}
      </div>
    </div>
  );
}

export function BarChart({ data = [], valueLabel = "items" }) {
  const max = Math.max(...data.map((item) => item.value), 1);
  return <div className="space-y-3">{data.length ? data.map((item, index) => (
    <div key={item.label}>
      <div className="mb-1 flex items-center justify-between gap-3 text-xs"><span className="truncate capitalize text-slate-600">{label(item.label)}</span><span className="font-semibold text-slate-900">{item.value} {valueLabel}</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${(item.value / max) * 100}%`, backgroundColor: palette[index % palette.length] }} /></div>
    </div>
  )) : <p className="text-sm text-slate-500">No activity recorded yet.</p>}</div>;
}

export function TrendChart({ data = [] }) {
  const max = Math.max(...data.map((item) => item.value), 1);
  const points = data.map((item, index) => `${data.length === 1 ? 50 : (index / (data.length - 1)) * 100},${88 - (item.value / max) * 70}`).join(" ");
  return <div>{data.length ? <><svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-36 w-full overflow-visible" role="img" aria-label="Applications in the last seven days"><line x1="0" y1="88" x2="100" y2="88" stroke="#cbd5e1" strokeWidth="1" /><polyline points={points} fill="none" stroke="#0d9488" strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />{data.map((item, index) => <circle key={item.date} cx={data.length === 1 ? 50 : (index / (data.length - 1)) * 100} cy={88 - (item.value / max) * 70} r="2.5" fill="#0d9488" vectorEffect="non-scaling-stroke" />)}</svg><div className="mt-2 flex justify-between text-[10px] text-slate-500">{data.map((item) => <span key={item.date}>{new Date(`${item.date}T00:00:00`).toLocaleDateString("en", { weekday: "short" })}</span>)}</div></> : <p className="text-sm text-slate-500">No applications in the last 7 days.</p>}</div>;
}
