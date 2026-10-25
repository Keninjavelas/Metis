export function BootScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-foreground font-display text-lg leading-none text-background">
          M
        </span>
        <span className="font-display text-2xl leading-none tracking-[-0.03em] text-foreground">Metis</span>
      </div>
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-border border-t-primary" />
      <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-secondary">
        Opening your workspace
      </p>
    </div>
  );
}
