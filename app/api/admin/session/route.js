import { authorize } from '../../../../lib/admin';
export const dynamic = 'force-dynamic';

export async function GET(req) {
  const { error, identity } = await authorize(req);
  return (
    error ||
    Response.json(identity, { headers: { 'Cache-Control': 'no-store' } })
  );
}
