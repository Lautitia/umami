import type { Prisma } from '@/generated/prisma/client';
import { ROLES } from '@/lib/constants';
import prisma from '@/lib/prisma';
import type { Auth } from '@/lib/types';

export function teamShareForUser(userId: string): Prisma.WebsiteTeamShareWhereInput {
  return {
    team: { deletedAt: null, members: { some: { userId } } },
    website: { deletedAt: null, userId: null, team: { deletedAt: null } },
  };
}

function manageableTeams(user: Auth['user']): Prisma.TeamWhereInput {
  return {
    deletedAt: null,
    ...(!user.isAdmin && {
      members: {
        some: { userId: user.id, role: { in: [ROLES.teamOwner, ROLES.teamManager] } },
      },
    }),
  };
}

export async function getWebsiteTeamShares(websiteId: string, ownerId: string, user: Auth['user']) {
  const select = { id: true, name: true };
  const [shared, available] = await Promise.all([
    prisma.client.team.findMany({
      where: {
        deletedAt: null,
        sharedWebsites: { some: { websiteId, website: { teamId: ownerId } } },
      },
      select,
      orderBy: { name: 'asc' },
    }),
    prisma.client.team.findMany({
      where: {
        ...manageableTeams(user),
        id: { not: ownerId },
        sharedWebsites: { none: { websiteId } },
      },
      select,
      orderBy: { name: 'asc' },
    }),
  ]);
  return { shared, available };
}

export async function changeWebsiteTeamShare(
  websiteId: string,
  ownerId: string,
  teamId: string,
  user: Auth['user'],
  action: 'add' | 'remove',
) {
  return prisma.transaction(async (tx: Prisma.TransactionClient) => {
    if (action === 'add') {
      const target = await tx.team.findFirst({
        where: { id: teamId, ...manageableTeams(user) },
        select: { id: true },
      });
      if (!target || target.id === ownerId) return false;
    }

    // Lock the website against transfer and recheck the owner before changing access.
    const { count } = await tx.website.updateMany({
      where: { id: websiteId, teamId: ownerId, deletedAt: null, team: manageableTeams(user) },
      data: { updatedAt: new Date() },
    });
    if (!count) return false;

    if (action === 'add') {
      await tx.websiteTeamShare.createMany({ data: [{ websiteId, teamId }], skipDuplicates: true });
    } else {
      await tx.websiteTeamShare.deleteMany({ where: { websiteId, teamId } });
    }
    return true;
  });
}
