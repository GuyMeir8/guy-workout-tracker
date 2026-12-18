export function ComingSoon({ title, phase }: { title: string; phase: number }) {
  return (
    <div className="animate-rise-in">
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-3 text-muted">Coming in phase {phase}.</p>
    </div>
  );
}
