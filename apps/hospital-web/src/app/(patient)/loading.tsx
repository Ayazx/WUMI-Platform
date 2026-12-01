export default function PatientPortalLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading patient screen">
      <div className="space-y-2 border-b border-line pb-6">
        <div className="wumi-sheen h-3 w-28 rounded-[var(--radius-sm)] bg-sunken" />
        <div className="wumi-sheen h-8 w-64 rounded-[var(--radius-sm)] bg-sunken" />
        <div className="wumi-sheen h-4 w-96 max-w-full rounded-[var(--radius-sm)] bg-sunken" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="wumi-sheen h-28 rounded-[var(--radius-md)] border border-line bg-raised"
          />
        ))}
      </div>
      <div className="wumi-sheen h-64 rounded-[var(--radius-md)] border border-line bg-raised" />
    </div>
  );
}
