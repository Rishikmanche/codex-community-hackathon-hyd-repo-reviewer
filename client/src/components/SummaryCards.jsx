const cards = [
  { key: 'critical', label: 'Critical', accent: 'text-danger-300', bg: 'bg-danger-500/15' },
  { key: 'high', label: 'High', accent: 'text-coral-300', bg: 'bg-coral-500/15' },
  { key: 'medium', label: 'Medium', accent: 'text-gold-300', bg: 'bg-gold-500/15' },
  { key: 'low', label: 'Low', accent: 'text-mint-300', bg: 'bg-mint-500/15' },
];

export default function SummaryCards({ summary }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card, index) => (
        <article
          key={card.key}
          className="glass-panel-soft animate-appear p-5"
          style={{ animationDelay: `${index * 90}ms` }}
        >
          <div className={`inline-flex rounded-2xl px-3 py-2 text-sm font-semibold ${card.bg} ${card.accent}`}>
            {card.label}
          </div>
          <div className="mt-5 flex items-end justify-between">
            <div>
              <p className="text-4xl font-display font-bold text-white">{summary[card.key]}</p>
              <p className="mt-2 text-sm text-brand-50/65">Reviewer comments</p>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
