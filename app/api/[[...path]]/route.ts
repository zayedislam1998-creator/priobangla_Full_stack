import { handleLocalApiRequest } from '../../../server/local-api.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function dispatch(request: Request): Promise<Response> {
  return handleLocalApiRequest(request);
}

export const GET = dispatch;
export const HEAD = dispatch;
export const POST = dispatch;
export const PUT = dispatch;
export const PATCH = dispatch;
export const DELETE = dispatch;