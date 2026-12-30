import { parseRequest } from '@/lib/request';
import { forbidden, json, ok } from '@/lib/response';
import type { Auth } from '@/lib/types';
import { canUpdateTeam } from '@/permissions/team';
import { getWebsite } from '@/queries/prisma/website';
import { changeWebsiteTeamShare, getWebsiteTeamShares } from '@/queries/prisma/websiteTeamShare';
import { changeTeamShare } from './schema';

type Context = { params: Promise<{ websiteId: string }> };

async function getManagedOwner(auth: Auth, websiteId: string) {
  if (process.env.CLOUD_MODE || !auth.user) return null;
  const website = await getWebsite(websiteId);
  if (!website?.teamId || website.deletedAt || website.userId) return null;
  return (await canUpdateTeam(auth, website.teamId)) ? website.teamId : null;
}

export async function GET(request: Request, { params }: Context) {
  const { auth, error } = await parseRequest(request);
  if (error) return error();
  const { websiteId } = await params;
  const ownerId = await getManagedOwner(auth, websiteId);
  if (!ownerId) return forbidden();

  return json(await getWebsiteTeamShares(websiteId, ownerId, auth.user));
}

export async function POST(request: Request, { params }: Context) {
  const { auth, body, error } = await parseRequest(request, changeTeamShare);
  if (error) return error();
  const { websiteId } = await params;
  const ownerId = await getManagedOwner(auth, websiteId);
  if (!ownerId) return forbidden();

  const changed = await changeWebsiteTeamShare(
    websiteId,
    ownerId,
    body.teamId,
    auth.user,
    body.action,
  );
  return changed ? ok() : forbidden();
}
