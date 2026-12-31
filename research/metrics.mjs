// Maximum cardinality matching prevents overlapping reference ranges and
// repeated predictions from crediting the same observation multiple times.
export function score(labels, findings) {
  const owner = new Map();
  function match(index, visited) {
    const finding = findings[index];
    for (const [j, label] of labels.entries()) {
      if (visited.has(j) || label.file !== finding.file || !label.lines.includes(finding.lineStart)) continue;
      visited.add(j);
      if (!owner.has(j) || match(owner.get(j), visited)) {
        owner.set(j, index);
        return true;
      }
    }
    return false;
  }
  findings.forEach((_, i) => match(i, new Set()));
  return metrics(owner.size, findings.length - owner.size, labels.length - owner.size);
}

export function metrics(tp, fp, fn) {
  return { tp, fp, fn, precision: tp / (tp + fp || 1), recall: tp / (tp + fn || 1),
    f1: 2 * tp / (2 * tp + fp + fn || 1) };
}

export function aggregate(rows) {
  const sum = field => rows.reduce((n, r) => n + r[field], 0);
  const tokens = rows.every(r => r.tokens !== null) ? sum('tokens') : null;
  const tp = sum('tp');
  return { ...metrics(tp, sum('fp'), sum('fn')), examples: rows.length,
    complete: rows.filter(r => r.complete).length, calls: sum('calls'),
    tokens, input: tokens === null ? null : sum('input'), output: tokens === null ? null : sum('output'),
    latencyMs: sum('latencyMs'), tpPerThousand: tokens ? 1000 * tp / tokens : null,
    unsupported: sum('unsupported'), duplicates: sum('duplicates'), relocated: sum('relocated') };
}
