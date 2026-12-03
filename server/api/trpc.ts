import 'server-only';

import { initTRPC, TRPCError } from '@trpc/server';

import {
  crossOriginRefusal,
  gateApplies,
  isLocalDevelopment,
  localDevelopmentRefusal,
} from '@/lib/dev/dev-route';
import {
  accessConfig,
  NOT_CONFIGURED_MESSAGE,
  publicAccess,
} from '@/server/access/config';
import { readSession } from '@/server/access/session';
import { addressOf, spend, type UsageKind } from '@/server/access/usage';
import { readVisitor, visitorSecret } from '@/server/access/visitor';
import { failureLine } from '@/server/storage/failures';
import { Refused } from '@/server/storage/refused';

type Context = { request: Request };

export const createContext = ({ req }: { req: Request }): Context => ({
  request: req,
});

const t = initTRPC.context<Context>().create({
  errorFormatter({ shape, error }) {
    const refusedInput =
      (error.code === 'BAD_REQUEST' || error.code === 'PARSE_ERROR') &&
      error.cause !== undefined;
    return {
      message: refusedInput
        ? 'Invalid request.'
        : failureLine(shape.message, ''),
      code: shape.code,
      data: {
        code: shape.data.code,
        httpStatus: shape.data.httpStatus,
        path: shape.data.path,
      },
    };
  },
});

export const router = t.router;

type VisitorOnContext = { id: string; name: string; orb: number };

async function visitorOf(request: Request): Promise<VisitorOnContext | null> {
  const secret = visitorSecret(isLocalDevelopment(new URL(request.url)));
  if (secret === null) return null;
  const visitor = await readVisitor(request, secret);
  return visitor && { id: visitor.id, name: visitor.name, orb: visitor.orb };
}

type Actor = {
  actor: string | null;
  visitor: VisitorOnContext | null;
  open: boolean;
  local: boolean;
};

async function actorOf(request: Request): Promise<Actor> {
  if (!gateApplies(new URL(request.url))) {
    const refusal = localDevelopmentRefusal(request, { allowDevHost: true });
    if (refusal)
      throw new TRPCError({
        code: refusal.status === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        message: refusal.message,
      });
    const visitor = await visitorOf(request);
    return {
      actor: visitor?.name ?? null,
      visitor,
      open: false,
      local: isLocalDevelopment(new URL(request.url)),
    };
  }
  const foreign = crossOriginRefusal(request, { allowDevHost: true });
  if (foreign)
    throw new TRPCError({ code: 'FORBIDDEN', message: foreign.message });
  const open = publicAccess();
  if (open === 'unconfigured')
    throw new TRPCError({
      code: 'SERVICE_UNAVAILABLE',
      message: NOT_CONFIGURED_MESSAGE,
    });
  if (open === 'public') {
    const visitor = await visitorOf(request);
    if (visitor === null)
      throw new TRPCError({
        code: 'UNAUTHORIZED',
        message: 'Reload the page to carry on.',
      });
    return { actor: visitor.name, visitor, open: true, local: false };
  }
  const config = accessConfig();
  if (config === null)
    throw new TRPCError({
      code: 'SERVICE_UNAVAILABLE',
      message: NOT_CONFIGURED_MESSAGE,
    });
  const session = await readSession(request, config.cookieSecret);
  if (session === null)
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
  const visitor = await visitorOf(request);
  return { actor: session.name, visitor, open: false, local: false };
}

export const gatedProcedure = t.procedure.use(async ({ ctx, next }) => {
  const result = await next({ ctx: await actorOf(ctx.request) });
  if (!result.ok && result.error.cause instanceof Refused)
    throw new TRPCError({
      code: result.error.cause.code,
      message: result.error.cause.message,
    });
  return result;
});

export const limited = (
  kind: UsageKind,
  when: (input: unknown) => boolean = () => true,
) =>
  t.middleware(async ({ ctx, input, next }) => {
    const { request, local, visitor } = ctx as Context & Partial<Actor>;
    let refund = async () => {};
    if (!local && when(input)) {
      const spent = await spend(kind, {
        visitor: visitor?.id ?? null,
        address: addressOf(request),
        secret: process.env.SAFEPOINT_COOKIE_SECRET ?? '',
      });
      if (!spent.ok)
        throw new TRPCError({
          code: 'TOO_MANY_REQUESTS',
          message: spent.message,
        });
      refund = spent.refund;
    }
    let refunded: Promise<void> | null = null;
    const refundUsage = () => (refunded ??= refund());
    return next({ ctx: { refundUsage } });
  });

export const failed = (
  error: unknown,
  otherwise = 'Failed.',
  code: TRPCError['code'] = 'BAD_GATEWAY',
) =>
  new TRPCError({
    code,
    message: error instanceof Error ? error.message : otherwise,
    cause: error,
  });

export const surfacedProcedure = gatedProcedure.use(async ({ next }) => {
  const result = await next();
  if (!result.ok && result.error.code === 'INTERNAL_SERVER_ERROR')
    throw failed(result.error.cause ?? result.error);
  return result;
});
