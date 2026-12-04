import { crossOriginRefusal } from '@/lib/dev/dev-route';
import { readStylesheets } from '@/lib/dev/stylesheets';

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return new Response(null, { status: 404 });
  }
  const refusal = crossOriginRefusal(request, { allowDevHost: true });
  if (refusal) return Response.json(refusal, { status: refusal.status });
  return Response.json(readStylesheets(process.cwd(), { preflight: true }));
}
