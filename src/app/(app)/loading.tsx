export default function Loading() {
  return <div role="status" aria-label="Cargando" className="grid animate-pulse gap-6"><div className="h-8 w-56 rounded-md bg-muted" /><div className="grid gap-4 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-lg bg-muted" />)}</div><div className="h-72 rounded-lg bg-muted" /></div>;
}
