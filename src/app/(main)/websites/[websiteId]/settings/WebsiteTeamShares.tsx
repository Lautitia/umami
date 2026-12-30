import { Button, Column, Heading, ListItem, Row, Select, Text } from '@umami/react-zen';
import { useState } from 'react';
import { ConfirmationForm } from '@/components/common/ConfirmationForm';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useApi, useMessages, useModified } from '@/components/hooks';
import { DialogButton } from '@/components/input/DialogButton';

type Team = { id: string; name: string };
type Change = { teamId: string; action: 'add' | 'remove' };

export function WebsiteTeamShares({ websiteId }: { websiteId: string }) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { get, post, useQuery, useMutation } = useApi();
  const { touch } = useModified();
  const [selected, setSelected] = useState<string>(null);
  const path = `/websites/${websiteId}/team-shares`;
  const { data, isLoading, error, refetch } = useQuery<{ shared: Team[]; available: Team[] }>({
    queryKey: ['website:team-shares', websiteId],
    queryFn: () => get(path),
  });
  const change = useMutation({
    mutationFn: (body: Change) => post(path, body),
    onSuccess: async () => {
      setSelected(null);
      touch('websites');
      await refetch();
    },
  });
  const { available = [], shared = [] } = data ?? {};
  const teamId = available.find(team => team.id === selected)?.id;

  return (
    <Column gap="4" data-test="website-team-shares">
      <Heading>{t('teamSharing.title')}</Heading>
      <Text color="muted">{t('teamSharing.description')}</Text>
      <LoadingPanel data={data} isLoading={isLoading} error={error} loadingPlacement="center">
        <Column gap="3">
          {shared.map(team => (
            <Row key={team.id} alignItems="center" gap="3" justifyContent="space-between">
              <Text truncate title={team.name}>
                {team.name}
              </Text>
              <Row alignItems="center" gap="3" style={{ flexShrink: 0 }}>
                <Text color="muted">{t(labels.viewOnly)}</Text>
                <DialogButton
                  label={t(labels.remove)}
                  title={t(labels.confirm)}
                  variant="quiet"
                  width="400px"
                  isDisabled={change.isPending}
                  onPress={() => change.reset()}
                >
                  {({ close }) => (
                    <ConfirmationForm
                      message={t.rich(messages.confirmRemove, {
                        target: team.name,
                        b: chunks => <b>{chunks}</b>,
                      })}
                      isLoading={change.isPending}
                      error={change.error}
                      onConfirm={() =>
                        change.mutate({ action: 'remove', teamId: team.id }, { onSuccess: close })
                      }
                      onClose={close}
                      buttonLabel={t(labels.remove)}
                      buttonVariant="danger"
                    />
                  )}
                </DialogButton>
              </Row>
            </Row>
          ))}
          {available.length ? (
            <Row gap="3" alignItems="center" wrap="wrap">
              <Select
                aria-label={t('teamSharing.select')}
                placeholder={t('teamSharing.select')}
                value={teamId ?? null}
                onChange={value => setSelected(value as string)}
                isDisabled={change.isPending}
                allowSearch
                buttonProps={{ style: { maxWidth: '100%' } }}
              >
                {available.map(team => (
                  <ListItem id={team.id} key={team.id}>
                    {team.name}
                  </ListItem>
                ))}
              </Select>
              <Button
                variant="primary"
                isDisabled={!teamId || change.isPending}
                onPress={() => change.mutate({ action: 'add', teamId })}
              >
                {t(labels.add)}
              </Button>
            </Row>
          ) : (
            <Text color="muted">{t('teamSharing.empty')}</Text>
          )}
          {change.isError && <div role="alert">{getErrorMessage(change.error)}</div>}
        </Column>
      </LoadingPanel>
    </Column>
  );
}
