const views = [
  ["Active Campaigns", "Review coverage, short-call buybacks, and diagonal exit targets."],
  ["Capital & Risk", "See how capital and net theta are distributed across open campaigns."],
  ["Historical", "Review closed campaigns and their realized returns."],
];

export default function Home() {
  return (
    <>
      <header className="border-b border-slate-800 bg-[#101217]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <div className="flex items-center gap-3 text-lg font-semibold tracking-tight">
            <span aria-hidden="true" className="h-4 w-4 -skew-x-12 rounded-sm bg-emerald-300" />
            PMCC Desk
          </div>
          <span className="text-sm text-slate-400">Development scaffold</span>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-10">
        <section className="rounded-xl border border-slate-800 bg-[#13161c] p-6 sm:p-9">
          <h1 className="text-2xl font-semibold tracking-tight">Campaign workbench</h1>
          <p className="mt-3 max-w-xl leading-relaxed text-slate-400">
            CSV import will populate this workspace with positions and market snapshots.
          </p>
        </section>
        <ul className="mt-5 grid gap-4 sm:grid-cols-3">
          {views.map(([name, description]) => (
            <li key={name} className="rounded-xl border border-slate-800 bg-[#13161c] p-5">
              <h2 className="font-medium text-emerald-300">{name}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{description}</p>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
