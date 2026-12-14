export function withTimeout(query, ms = 8000) {
  return query && typeof query.abortSignal === "function"
    ? query.abortSignal(AbortSignal.timeout(ms))
    : query;
}
