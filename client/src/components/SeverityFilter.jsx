const options = [
  { key: 'all', label: 'All' },
  { key: 'critical', label: 'Critical' },
  { key: 'high', label: 'High' },
  { key: 'medium', label: 'Medium' },
  { key: 'low', label: 'Low' },
];

export default function SeverityFilter({ active, counts, onChange }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          onClick={() => onChange(option.key)}
          className={`pill transition ${
            active === option.key
              ? 'border-brand-300/50 bg-brand-300/15 text-white'
              : 'border-white/10 bg-white/5 text-brand-50/70 hover:bg-white/10'
          }`}
        >
          {option.label}
          <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[11px]">
            {option.key === 'all'
              ? counts.critical + counts.high + counts.medium + counts.low
              : counts[option.key]}
          </span>
        </button>
      ))}
    </div>
  );
}
