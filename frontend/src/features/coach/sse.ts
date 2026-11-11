export type SseState = { index: number; pending: string };

export function readCoachEvents(responseText: string, state: SseState): Record<string, unknown>[] {
  state.pending += responseText.slice(state.index);
  state.index = responseText.length;
  const lines = state.pending.split('\n');
  state.pending = lines.pop() ?? '';

  return lines.flatMap((line) => {
    if (!line.startsWith('data: ')) return [];
    try {
      const value = JSON.parse(line.slice(6));
      return value && typeof value === 'object' ? [value as Record<string, unknown>] : [];
    } catch {
      return [];
    }
  });
}
