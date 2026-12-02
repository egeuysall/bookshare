export function date(ms: number): string {
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
export function dateTime(ms: number): string {
  return new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
export function dayRange(from: number, min: number, max: number): string {
  const f = (d: number) => new Date(from + d * 86_400_000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${f(min)} to ${f(max)}`;
}
export function errorMessage(error: unknown): string {
  if (typeof error === 'object' && error && 'data' in error && typeof error.data === 'string') return error.data;
  return 'Something went wrong. Try again.';
}
