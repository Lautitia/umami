import { Icon, Row, Text } from '@umami/react-zen';
import { DataGrid } from '@/components/common/DataGrid';
import Link from '@/components/common/Link';
import {
  useLoginQuery,
  useMessages,
  useMobile,
  useNavigation,
  useUserWebsitesQuery,
} from '@/components/hooks';
import { Favicon } from '@/index';
import { WebsitesTable } from './WebsitesTable';

export function WebsitesDataTable({
  userId,
  teamId,
  showActions = true,
}: {
  userId?: string;
  teamId?: string;
  showActions?: boolean;
}) {
  const { user } = useLoginQuery();
  const { t } = useMessages();
  const { isPhone } = useMobile();
  const queryResult = useUserWebsitesQuery({ userId: userId || user?.id, teamId });
  const { renderUrl } = useNavigation();

  const renderLink = (row: any) => (
    <Row alignItems="center" gap="3" minWidth="0" width="100%">
      <Icon size="md" color="muted" style={{ flexShrink: 0 }}>
        <Favicon domain={row.domain} />
      </Icon>
      <Row
        gap={isPhone ? '1' : '3'}
        minWidth="0"
        style={{ flexDirection: isPhone ? 'column' : 'row' }}
      >
        <Text truncate title={row.name} style={{ maxWidth: '100%' }}>
          <Link href={renderUrl(`/websites/${row.id}`, false)}>{row.name}</Link>
        </Text>
        {row.isTeamShared && (
          <Text size="sm" color="muted" style={{ flexShrink: 0 }}>
            {t('teamSharing.badge')}
          </Text>
        )}
      </Row>
    </Row>
  );

  return (
    <DataGrid query={queryResult} allowSearch allowPaging>
      {({ data }) => (
        <WebsitesTable data={data} showActions={showActions} renderLink={renderLink} />
      )}
    </DataGrid>
  );
}
