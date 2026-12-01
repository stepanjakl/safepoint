import * as React from 'react';

if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
  const internals = (React as unknown as Record<string, object | undefined>)
    .__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  if (internals && 'recentlyCreatedOwnerStacks' in internals) {
    Object.defineProperty(internals, 'recentlyCreatedOwnerStacks', {
      configurable: true,
      get: () => 0,
      set: () => {},
    });
  }
}

export type Written = {
  name: string;
  library: boolean;
  file?: string;
  line?: number;
  column?: number;
};

type Frame = {
  methodName: string;
  file: string;
  line1: number;
  column1: number;
  server: boolean;
};

type Owner = {
  _debugStack?: Error;
  debugStack?: Error;
  _debugOwner?: Owner | null;
  owner?: Owner | null;
};

const SERVER = 'about://React/Server/';
const DEPTH = 5;

function fiberOf(element: Element): Owner | undefined {
  const key = Object.keys(element).find((name) =>
    name.startsWith('__reactFiber$'),
  );
  return key
    ? ((element as unknown as Record<string, Owner>)[key] ?? undefined)
    : undefined;
}

const FACTORY = /\/next\/dist\/compiled\/react|fakeJSXCallSite|UnknownOwner/;
const BOTTOM = 'react_stack_bottom_frame';

const FRAME = /at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/;
const componentName = (method = '') => {
  const name = method.replace(/^(?:Object\.|bound |new )/, '');
  return /^[A-Z]\w*$/.test(name) ? name : undefined;
};

function writerOf(
  stack: Error | undefined,
): (Frame & { name?: string }) | undefined {
  const lines = stack?.stack?.split('\n').slice(1) ?? [];
  const end = lines.findIndex((text) => text.includes(BOTTOM));
  const frames = lines
    .slice(0, end < 0 ? undefined : end)
    .filter((text) => !FACTORY.test(text))
    .map((text) => FRAME.exec(text));
  const match = frames[0];
  if (!match) return undefined;
  const server = match[2]!.startsWith(SERVER);
  return {
    methodName: match[1] ?? '',
    file: server ? match[2]!.slice(SERVER.length) : match[2]!,
    line1: Number(match[3]),
    column1: Number(match[4]),
    server,
    name: frames.map((frame) => componentName(frame?.[1])).find(Boolean),
  };
}

type Original = { file: string; line1: number; column1: number };
const mapped = new Map<string, Promise<Original | undefined>>();
const keyOf = (frame: Frame) => `${frame.file}:${frame.line1}:${frame.column1}`;

function original(frames: Frame[]) {
  for (const server of [false, true]) {
    const fresh = frames.filter(
      (frame) => frame.server === server && !mapped.has(keyOf(frame)),
    );
    if (fresh.length === 0) continue;
    const reply = fetch('/__nextjs_original-stack-frames', {
      method: 'POST',
      body: JSON.stringify({
        frames: fresh.map(({ methodName, file, line1, column1 }) => ({
          methodName,
          file,
          line1,
          column1,
          arguments: [],
        })),
        isServer: server,
        isEdgeServer: false,
        isAppDirectory: true,
      }),
    })
      .then((response) => (response.ok ? response.json() : []))
      .catch(() => []) as Promise<
      { value?: { originalStackFrame?: Original | null } }[]
    >;
    fresh.forEach((frame, index) => {
      mapped.set(
        keyOf(frame),
        reply.then((results) => {
          const found = results[index]?.value?.originalStackFrame;
          if (!found) mapped.delete(keyOf(frame));
          return found ?? undefined;
        }),
      );
    });
  }
  return Promise.all(frames.map((frame) => mapped.get(keyOf(frame))!));
}

export async function componentsOf(element: Element): Promise<Written[]> {
  const steps: { name?: string; frame: Frame; library: boolean }[] = [];
  let apps = 0;
  for (
    let node: Owner | null | undefined = fiberOf(element);
    node && apps < DEPTH;
    node = node._debugOwner ?? node.owner
  ) {
    const frame = writerOf(node._debugStack ?? node.debugStack);
    if (!frame) continue;
    const library =
      frame.file.includes('/node_modules/') ||
      !/^(?:webpack-internal|webpack|file):/.test(frame.file);
    if (library && apps > 0) continue;
    const { name } = frame;
    if (library && !name) continue;
    steps.push({ name, frame, library });
    if (!library) apps += 1;
  }
  const own = steps.filter((step) => !step.library);
  const sources = await original(own.map((step) => step.frame));
  return steps.map((step) => {
    const source = step.library ? undefined : sources[own.indexOf(step)];
    return {
      name:
        step.name ?? source?.file?.split('/').at(-1) ?? step.frame.methodName,
      library: step.library,
      file: source?.file,
      line: source?.line1,
      column: source?.column1,
    };
  });
}
