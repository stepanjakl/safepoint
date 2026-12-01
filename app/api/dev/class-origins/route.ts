import type { Step } from '@/lib/dev/class-origins';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return new Response(null, { status: 404 });
  }
  const { steps, tokens } = (await request.json()) as {
    steps: Step[];
    tokens: string[];
  };
  const { classOrigins } = await import('@/lib/dev/class-origins');
  return Response.json(classOrigins(process.cwd(), steps, tokens));
}
