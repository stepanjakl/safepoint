import { NextResponse, type NextRequest } from 'next/server';

import { decideAccess, type AccessDecision } from '@/server/access/decision';
import { visitorToIssue } from '@/server/access/issue-visitor';
import { VISITOR_COOKIE } from '@/server/access/visitor';

function answer(
  request: NextRequest,
  decision: AccessDecision,
  cookie?: string,
) {
  switch (decision.kind) {
    case 'pass': {
      if (cookie === undefined) return NextResponse.next();
      const headers = new Headers(request.headers);
      const carried = (headers.get('cookie') ?? '')
        .split(';')
        .map((part) => part.trim())
        .filter((part) => part && !part.startsWith(`${VISITOR_COOKIE}=`));
      headers.set('cookie', [...carried, cookie].join('; '));
      return NextResponse.next({ request: { headers } });
    }
    case 'sign-in':
      return NextResponse.redirect(new URL(decision.location, request.url));
    case 'unauthorized':
      return NextResponse.json(
        { kind: 'error', message: 'Sign in required.' },
        { status: 401 },
      );
    case 'unconfigured':
      return new NextResponse(decision.message, {
        status: 503,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
  }
}

export async function proxy(request: NextRequest) {
  const decision = await decideAccess(request);
  const issued = await visitorToIssue(request);
  const response = answer(
    request,
    decision,
    issued ? `${issued.name}=${issued.value}` : undefined,
  );
  if (issued) response.cookies.set(issued.name, issued.value, issued.options);
  return response;
}

export const config = {
  matcher: ['/((?!_next/|icon\\.svg$|\\.well-known/workflow/).*)'],
};
