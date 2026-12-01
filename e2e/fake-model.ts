import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import { resolve } from 'node:path';

/**
 * F27 (honest-reading): a fake OpenAI-compatible model for Playwright, so no e2e test ever reaches a real Ollama.
 * The main e2e server is started with EXTRACT_BASE_URL at FAKE_MODEL_URL (playwright.config.ts). While the fake is
 * down nothing listens there, and an upload with no recording fails as model_unreachable.
 *
 * It lists one model and answers every chat completion with the reply recorded for the Form 29 specimen PDF, so a
 * live reading of any file reads as that notice. It reads and drops the request body (the page images).
 */

export const FAKE_MODEL_PORT = 3219;
export const FAKE_MODEL_URL = `http://127.0.0.1:${FAKE_MODEL_PORT}/v1`;
export const FAKE_MODEL_NAME = 'qwen2.5vl:7b';

/** The raw reply recorded for fixtures/specimens/specimen-2-form29.pdf (the recording the app replays for it). */
export function recordedForm29Raw(): string {
  const pdf = readFileSync(resolve('fixtures/specimens/specimen-2-form29.pdf'));
  const hash = createHash('sha256').update(pdf).digest('hex');
  const path = resolve('packages/notice-extract/fixtures', `${hash}.json`);
  let fixture: { raw?: unknown };
  try {
    fixture = JSON.parse(readFileSync(path, 'utf8')) as { raw?: unknown };
  } catch (e) {
    throw new Error(`fake model: no recording for specimen-2-form29.pdf at ${path} (${(e as Error).message})`);
  }
  if (typeof fixture.raw !== 'string') throw new Error(`fake model: the recording at ${path} has no raw reply`);
  return fixture.raw;
}

export type FakeModel = {
  stop(): Promise<void>;
  /** Requests answered so far: model listings and chat completions. */
  calls: () => { models: number; chat: number };
};

const json = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

/** Starts the fake on 127.0.0.1:3219. Rejects with a plain message when the port is taken. */
export async function startFakeModel(): Promise<FakeModel> {
  const raw = recordedForm29Raw();
  const calls = { models: 0, chat: 0 };
  const server = createServer((req, res) => {
    const path = (req.url ?? '').split('?')[0];
    // drain the body before answering; it is never kept
    req.on('data', () => {});
    req.on('end', () => {
      if (req.method === 'GET' && path === '/v1/models') {
        calls.models++;
        return json(res, 200, { object: 'list', data: [{ id: FAKE_MODEL_NAME, object: 'model' }] });
      }
      if (req.method === 'POST' && path === '/v1/chat/completions') {
        calls.chat++;
        // not text/event-stream, so the Ollama provider reads it as one whole reply
        return json(res, 200, { object: 'chat.completion', model: FAKE_MODEL_NAME, choices: [{ index: 0, message: { role: 'assistant', content: raw }, finish_reason: 'stop' }] });
      }
      json(res, 404, { error: 'not found' });
    });
  });

  await new Promise<void>((ok, fail) => {
    const onError = (e: NodeJS.ErrnoException) =>
      fail(
        new Error(
          e.code === 'EADDRINUSE'
            ? `fake model: port ${FAKE_MODEL_PORT} is taken. Stop whatever listens there (another fake model, or a model server) and run again.`
            : `fake model: could not listen on 127.0.0.1:${FAKE_MODEL_PORT} (${e.code ?? e.message})`,
        ),
      );
    server.once('error', onError);
    server.listen(FAKE_MODEL_PORT, '127.0.0.1', () => {
      server.off('error', onError);
      ok();
    });
  });

  let stopped: Promise<void> | null = null;
  return {
    calls: () => ({ ...calls }),
    stop: () =>
      (stopped ??= new Promise<void>((ok) => {
        server.closeAllConnections();
        server.close(() => ok());
      })),
  };
}
