// Single-choice chips in place of a native <select>: every option is visible
// and one tap picks it.

export function Choice<T extends string | number>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string; note?: string }[]; onChange: (v: T) => void; label?: string;
}) {
  return (
    <div className="pick-chips choice" role="radiogroup" aria-label={label}>
      {options.map(o => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={o.value === value}
          className={`chip${o.value === value ? ' on' : ''}`} onClick={e => { e.stopPropagation(); onChange(o.value); }}>
          {o.label}{o.note && <small>{o.note}</small>}
        </button>
      ))}
    </div>
  );
}
