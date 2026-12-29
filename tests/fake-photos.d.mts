type State = { calls: { url: string; headers: Record<string, string>; body: unknown }[]; commons: boolean; geminiFinish: string };
export const photoState: State;
export function withFakePhotos(real: typeof fetch): typeof fetch;
