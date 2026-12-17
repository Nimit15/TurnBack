import { dispatchNextApiRequest } from '../../../lib/serverRuntime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return dispatchNextApiRequest(request);
}

export async function POST(request: Request) {
  return dispatchNextApiRequest(request);
}

export async function OPTIONS(request: Request) {
  return dispatchNextApiRequest(request);
}
