export function PageHead({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6 pt-1">
      <div><h1 className="text-[30px] md:text-[34px] font-medium tracking-[-0.02em] leading-tight">{title}</h1>{sub && <div className="text-sm text-muted mt-1.5 max-w-2xl">{sub}</div>}</div>
      {children && <div className="flex flex-wrap gap-2 items-center">{children}</div>}
    </div>
  );
}
