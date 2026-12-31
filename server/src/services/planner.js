import { redactSensitiveText } from './redaction.js';

export const roles = {
  correctness: 'logic, boundary conditions, state transitions and incorrect results',
  security: 'authorization, untrusted input, sensitive data and unsafe data handling',
  reliability: 'error paths, resources, async ordering, retries and recovery',
};

export const modes = ['rules', 'single', 'fixed', 'adaptive', 'no-routing', 'no-context', 'no-verification'];

const signals = {
  correctness: /\b(if|else|return|throw|case|switch|for|while|break|null|undefined|None|length|size)\b|[=!<>]=|[<>]|[?&|]{2}|\[[^\]]+\]/i,
  security: /auth|permission|access|user|token|password|secret|cookie|session|credential|encrypt|sanitiz|validat|header|request|query|input|path|upload|config|role|admin|login|url/i,
  reliability: /async|await|promise|fetch|timeout|retry|catch|throw|error|except|finally|close|open\(|stream|read|write|connect|lock|queue|callback|race|abort|fail|cleanup/i,
};

export function planReview(diff, mode) {
  if (!modes.includes(mode)) throw Error('Unknown review mode');
  const counts = { correctness: 0, security: 0, reliability: 0 };
  const hunks = [];
  let changed = 0;
  for (const file of diff.files) {
    for (const hunk of file.hunks) {
      const scores = { correctness: 0, security: 0, reliability: 0 };
      for (const line of hunk.lines) {
        if (line.sign === ' ') continue;
        changed++;
        for (const role of Object.keys(roles)) {
          if (signals[role].test(line.evidence)) scores[role]++;
        }
      }
      for (const role of Object.keys(roles)) {
        if (role !== 'correctness' && signals[role].test(file.path)) scores[role]++;
        counts[role] += scores[role];
      }
      hunks.push({ ...hunk, path: redactSensitiveText(file.path), scores });
    }
  }
  const complexity = changed + 3 * hunks.length + 4 * diff.files.length + counts.correctness;
  const adaptive = !['rules', 'single', 'fixed', 'no-routing'].includes(mode);
  const active = mode === 'rules' ? [] : mode === 'single' ? ['general'] :
    Object.keys(roles).filter(role => !adaptive || role === 'correctness' || counts[role] > 0 || complexity >= 120);
  const agents = active.map(role => {
    const weight = 1 + Math.sqrt(counts[role] ?? 0);
    const output = adaptive ? Math.min(320, 144 + Math.ceil(complexity / 3 + weight * 12)) :
      role === 'general' ? 384 : 256;
    return { role, weight: adaptive ? weight : 1, output };
  });
  return { agents, counts, complexity, hunks, focused: !['single', 'fixed', 'no-context'].includes(mode) };
}

export function evidenceWindows(plan, role) {
  const blocks = [];
  for (const hunk of plan.hunks) {
    const relevant = !plan.focused || role === 'correctness' || !plan.counts[role] || hunk.scores[role] > 0;
    if (!relevant) continue;
    const lines = hunk.lines;
    const keep = new Set();
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].sign === ' ') continue;
      // Preserve a small neighborhood around each edit, including deletions.
      for (let k = Math.max(0, i - 1); k <= Math.min(lines.length - 1, i + 1); k++) keep.add(k);
    }
    const visible = [];
    const text = [hunk.path, redactSensitiveText(hunk.header)];
    let previous;
    for (const [i, line] of lines.entries()) {
      if (plan.focused && !keep.has(i)) continue;
      if (previous !== undefined && previous + 1 !== i) text.push('...');
      text.push((line.id ? '+' + line.id : line.sign) + ' ' + line.evidence);
      previous = i;
      visible.push(line);
    }
    blocks.push({ path: hunk.path, text: text.join('\n'), lines: visible, risk: hunk.scores[role] ?? 0 });
  }
  if (plan.focused) blocks.sort((a, b) => b.risk - a.risk);
  return blocks;
}
