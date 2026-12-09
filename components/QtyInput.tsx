'use client';

/** Tablet için büyük −/+ düğmeli miktar girişi. Değer metin olarak tutulur ("1,5" gibi). */
export default function QtyInput({
  value,
  onChange,
  unit,
  disabled = false,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  unit?: string;
  disabled?: boolean;
  id?: string;
}) {
  const step = (delta: number) => {
    const current = Number(value.replace(',', '.'));
    const base = Number.isFinite(current) ? current : 0;
    const next = Math.max(0, Math.round((base + delta) * 1000) / 1000);
    onChange(String(next).replace('.', ','));
  };

  return (
    <div className="flex items-stretch gap-2">
      <button
        type="button"
        onClick={() => step(-1)}
        disabled={disabled}
        aria-label="Azalt"
        className="h-16 w-16 shrink-0 rounded-xl border-2 border-slate-300 bg-white text-4xl font-bold text-slate-700 active:bg-slate-200 disabled:opacity-50"
      >
        −
      </button>
      <div className="relative min-w-0 flex-1">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9.,]/g, ''))}
          className="h-16 w-full rounded-xl border-2 border-slate-300 bg-white px-3 text-center text-3xl font-bold focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
        />
        {unit ? (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-base font-semibold text-slate-400">
            {unit}
          </span>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => step(1)}
        disabled={disabled}
        aria-label="Artır"
        className="h-16 w-16 shrink-0 rounded-xl border-2 border-slate-300 bg-white text-4xl font-bold text-slate-700 active:bg-slate-200 disabled:opacity-50"
      >
        +
      </button>
    </div>
  );
}
