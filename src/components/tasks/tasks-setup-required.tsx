type TasksSetupRequiredProps = {
  errorMessage?: string;
};

export function TasksSetupRequired({ errorMessage }: TasksSetupRequiredProps) {
  return (
    <div className="mx-auto max-w-2xl rounded-xl border border-amber-300 bg-amber-50 p-6 shadow-sm">
      <h2 className="text-xl font-bold text-navy">Tasks module needs a refresh</h2>
      <p className="mt-2 text-sm text-navy/80">
        The Tasks page could not load. This usually happens when the database is
        missing the tasks tables (common on the pilot database after a schema
        update) or the dev server needs a restart after Prisma changes.
      </p>
      {errorMessage ? (
        <p className="mt-3 rounded-lg bg-white px-3 py-2 font-mono text-xs text-red-700">
          {errorMessage}
        </p>
      ) : null}
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-navy/90">
        <li>Stop the running dev server (Ctrl+C in the terminal).</li>
        <li>
          Pilot mode:{" "}
          <code className="rounded bg-white px-1.5 py-0.5">npm run pilot:dev</code>{" "}
          (syncs schema to <code className="rounded bg-white px-1.5 py-0.5">olog_pilot</code>{" "}
          and restarts the server)
        </li>
        <li>
          Dev database:{" "}
          <code className="rounded bg-white px-1.5 py-0.5">npm run dev</code>
        </li>
        <li>Reload this page.</li>
      </ol>
    </div>
  );
}
