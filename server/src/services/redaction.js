// Redact common credential shapes in excerpts before returning, persisting, or
// sending them to a model. This is defense-in-depth, not a complete DLP system.
export function redactSensitiveText(value) {
  return String(value ?? '')
    .replace(/(\b(?:api[_-]?key|secret|token|password|passwd|client[_-]?secret)\b\s*[:=]\s*)(["'`])[^"'\x60\r\n]{8,}\2/gi, '$1$2[REDACTED]$2')
    .replace(/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, '[REDACTED_AWS_ID]')
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-(?:proj-)?[A-Za-z0-9_-]{16,})\b/g, '[REDACTED_TOKEN]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[REDACTED_JWT]');
}
