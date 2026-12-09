// Küçük ortak arayüz parçaları.

export function Loading({ text = 'Yükleniyor…' }: { text?: string }) {
  return <p className="rounded-2xl bg-white p-6 text-center text-lg text-slate-500 shadow-sm">{text}</p>;
}

export function EmptyState({ text }: { text: string }) {
  return (
    <p className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-8 text-center text-lg text-slate-500">
      {text}
    </p>
  );
}

export function ErrorBox({ text }: { text: string }) {
  return (
    <p className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 font-semibold text-red-700">⚠️ {text}</p>
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T;
  onChange: (value: T) => void;
  items: { value: T; label: string }[];
}) {
  return (
    <div className="grid gap-2 rounded-2xl bg-slate-200 p-1" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          onClick={() => onChange(item.value)}
          className={`h-14 rounded-xl text-lg font-bold transition ${
            value === item.value ? 'bg-white text-slate-900 shadow' : 'text-slate-600 active:bg-slate-300'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
