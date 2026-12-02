// F27: where a reading came from, and whether a local model is there to read a new file.
// Imports nothing from intake.ts, which imports modelReachable from here.

export type ReadingKind = 'recorded' | 'live' | 'manual';
export type Reading = { kind: ReadingKind; label: string; detail: string };
/** The stored meta of a reading. `provider` is a string: stored JSON can hold `manual`, which ExtractMeta does not allow. */
export type StoredMeta = { provider: string; model: string };

/**
 * The hosted demo (Render sets RENDER=true; HOSTED_DEMO=1 elsewhere): no model runs there, so the specimens replay
 * their recorded readings and live reading is only for a copy run on your own machine.
 */
export const hostedDemo = (env: Record<string, string | undefined> = process.env) => env.RENDER === 'true' || env.HOSTED_DEMO === '1';

/** The source of a stored reading, from its meta only. Null for a provider the app cannot name. */
export function readingOf(meta: StoredMeta): Reading | null {
  const model = meta.model;
  switch (meta.provider) {
    case 'fixture':
      return { kind: 'recorded', label: 'Recorded reading (demo)', detail: `A saved reply from ${model}, replayed for this exact file. No model ran just now.` };
    case 'ollama':
      return { kind: 'live', label: 'Read live by a local model', detail: `${model} read this file on this machine.` };
    case 'bedrock':
      return { kind: 'live', label: 'Read live by a cloud model', detail: `${model} on Amazon Bedrock read this file.` };
    case 'manual':
      return { kind: 'manual', label: 'Typed in by you', detail: 'No model read this notice. Every value is as you typed it.' };
    default:
      return null;
  }
}

/**
 * One GET {baseUrl}/models: true only for a 200 whose JSON lists `model` in `data[].id`. Never throws and never logs.
 * The timeout covers the body too, so a server that stalls after the headers also gives false. Redirects are not
 * followed, so the probe stays on the configured host. It sends nothing of the notice.
 */
export async function modelReachable(c: { baseUrl: string; model: string }, opts?: { timeoutMs?: number }): Promise<boolean> {
  const url = `${c.baseUrl.replace(/\/$/, '')}/models`;
  try {
    const res = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(opts?.timeoutMs ?? 1500), redirect: 'manual' });
    if (res.status !== 200) {
      await res.body?.cancel().catch(() => {});
      return false;
    }
    const body = (await res.json()) as { data?: unknown } | null;
    return !!body && Array.isArray(body.data) && body.data.some((m) => (m as { id?: unknown } | null)?.id === c.model);
  } catch {
    return false;
  }
}
