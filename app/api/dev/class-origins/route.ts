import type { Step } from '@/lib/dev/class-origins';
import { crossOriginRefusal } from '@/lib/dev/dev-route';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return new Response(null, { status: 404 });
  }
  const refusal = crossOriginRefusal(request, { allowDevHost: true });
  if (refusal) return Response.json(refusal, { status: refusal.status });
  const { steps, tokens } = (await request.json()) as {
    steps: Step[];
    tokens: string[];
  };
  const { classOrigins } = await import('@/lib/dev/class-origins');
  return Response.json(classOrigins(process.cwd(), steps, tokens));
}
