'use client';
import { Loading } from '@umami/react-zen';
import { createContext, type ReactNode } from 'react';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useWebsiteQuery } from '@/components/hooks/queries/useWebsiteQuery';
import { useNavigation } from '@/components/hooks/useNavigation';
import type { Website } from '@/generated/prisma/client';

export const WebsiteContext = createContext<
  Website & {
    isTeamShared?: boolean;
    canManageTeamShares?: boolean;
  }
>(null);

export function WebsiteProvider({
  websiteId,
  children,
}: {
  websiteId: string;
  children: ReactNode;
}) {
  const { teamId } = useNavigation();
  const { data: website, isFetching, isLoading, isError } = useWebsiteQuery(websiteId);

  if (isFetching && isLoading) {
    return <Loading placement="absolute" />;
  }

  if (isError) return <ErrorMessage />;

  if (!website || website.id !== websiteId) {
    return null;
  }

  // A member of both teams still sees the read-only view in the receiving workspace.
  const value = teamId && website.teamId !== teamId ? { ...website, isTeamShared: true } : website;
  return <WebsiteContext.Provider value={value}>{children}</WebsiteContext.Provider>;
}
