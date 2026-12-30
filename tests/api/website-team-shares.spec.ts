import { expect, test } from './fixtures';
import { UNKNOWN_UUID } from './helpers/constants';
import { createTeam, createWebsite, deleteTeam, uniqueSlug } from './helpers/entities';

test('team sharing requires management of both teams to grant, only the source to revoke', async ({
  admin,
  user,
  viewer,
  api,
  seed,
}) => {
  const source = await createTeam(admin);
  const target = await createTeam(user);
  const other = await createTeam(admin);
  try {
    const site = await createWebsite(admin, { teamId: source.id });
    const path = `/api/websites/${site.id}/team-shares`;
    const grant = { action: 'add', teamId: target.id };
    expect((await api.get(path)).status).toBe(401);
    expect((await user.get(path)).status).toBe(403);
    expect((await admin.get(`/api/websites/${seed.website.id}/team-shares`)).status).toBe(403);
    expect((await admin.post(path, { ...grant, teamId: source.id })).status).toBe(403);
    expect((await admin.post(path, { ...grant, teamId: UNKNOWN_UUID })).status).toBe(403);
    expect((await admin.post(path, { ...grant, role: 'team-manager' })).status).toBe(400);
    for (const member of [user, viewer]) {
      expect((await member.post('/api/teams/join', { accessCode: source.accessCode })).status).toBe(
        200,
      );
      expect((await member.post(path, grant)).status).toBe(403);
    }
    for (const id of [seed.user.id, seed.viewer.id]) {
      expect(
        (await admin.post(`/api/teams/${source.id}/users/${id}`, { role: 'team-manager' })).status,
      ).toBe(200);
    }
    expect((await viewer.post(path, grant)).status).toBe(403);
    expect((await user.post(path, { ...grant, teamId: other.id })).status).toBe(403);
    expect((await user.get(path)).body.available).toContainEqual({
      id: target.id,
      name: target.name,
    });
    expect((await user.post(path, grant)).status).toBe(200);
    expect((await user.post(path, grant)).status).toBe(200);
    expect((await user.get(path)).body.shared).toEqual([{ id: target.id, name: target.name }]);
    expect((await admin.post(path, { ...grant, teamId: other.id })).status).toBe(200);
    for (const teamId of [other.id, other.id, target.id]) {
      expect((await user.post(path, { action: 'remove', teamId })).status).toBe(200);
    }
    expect((await user.get(path)).body.shared).toEqual([]);
  } finally {
    for (const team of [source, target, other]) await deleteTeam(admin, team.id);
  }
});

test('shared analytics follow current membership, without granting management or republication', async ({
  admin,
  user,
  viewer,
  api,
  seed,
}) => {
  const source = await createTeam(admin);
  const b = await createTeam(user);
  const c = await createTeam(admin);
  const site = await createWebsite(admin, { teamId: source.id, shareId: uniqueSlug('public') });
  const path = `/api/websites/${site.id}`;
  const grants = `${path}/team-shares`;
  const charts = `/api/websites/charts?ids=${site.id},${seed.website.id}`;
  const list = `/api/teams/${b.id}/websites?search=${site.name}`;
  const stats = `${path}/stats?period=7day`;
  try {
    expect(
      (
        await api.post('/api/send', {
          type: 'event',
          payload: { website: site.id, hostname: site.domain, url: '/before', ip: '10.0.9.3' },
        })
      ).status,
    ).toBe(200);
    expect((await user.get(path)).status).toBe(401);
    expect((await user.get(list)).body.data).toEqual([]);
    for (const teamId of [b.id, c.id]) {
      expect((await admin.post(grants, { action: 'add', teamId })).status).toBe(200);
    }
    expect((await viewer.get(stats)).status).toBe(401);
    expect((await viewer.post('/api/teams/join', { accessCode: c.accessCode })).status).toBe(200);
    const row = { id: site.id, teamId: source.id, isTeamShared: true, shareId: null };
    for (const data of [(await user.get(path)).body, (await user.get(list)).body.data[0]]) {
      expect(data).toMatchObject(row);
      expect(data).not.toHaveProperty('replayConfig');
      expect(data).not.toHaveProperty('createUser');
    }
    await expect.poll(async () => (await user.get(stats)).body.pageviews).toBe(1);
    expect((await viewer.get(stats)).body).toEqual((await admin.get(stats)).body);
    expect(Object.keys((await user.get(charts)).body.data)).toEqual([site.id]);
    expect((await user.get(grants)).status).toBe(403);
    expect((await user.post(grants, { action: 'add', teamId: c.id })).status).toBe(403);
    expect((await user.get(`${path}/shares`)).status).toBe(401);
    for (const resource of ['export', 'replays']) {
      expect((await user.get(`${path}/${resource}`, { params: seed.range })).status).toBe(401);
    }
    for (const resource of ['events', 'sessions', 'pageviews']) {
      expect((await user.get(`${path}/${resource}?period=7day`)).status).toBe(200);
    }
    expect((await user.post(`${path}/shares`, { name: 'deny' })).status).toBe(401);
    expect(
      (
        await user.post('/api/boards', {
          type: 'website',
          name: 'deny',
          description: '',
          parameters: { websiteId: site.id },
        })
      ).body.error.message,
    ).toBe('Board contains inaccessible entities.');
    expect((await user.post(path, { name: 'deny' })).status).toBe(401);
    expect((await user.post(`${path}/reset`)).status).toBe(401);
    expect((await user.post(`${path}/transfer`, { userId: seed.user.id })).status).toBe(401);
    expect((await user.del(path)).status).toBe(401);
    expect((await user.post('/api/teams/join', { accessCode: c.accessCode })).status).toBe(200);
    const all = await user.get(`/api/websites?includeTeams=1&search=${site.name}&pageSize=1`);
    expect(all.body.count).toBe(1);
    expect(all.body.data[0]).toMatchObject(row);
    expect((await admin.post(grants, { action: 'remove', teamId: b.id })).status).toBe(200);
    expect((await user.get(list)).body.data).toEqual([]);
    expect((await user.get(stats)).status).toBe(200);
    expect((await admin.del(`/api/teams/${c.id}/users/${seed.user.id}`)).status).toBe(200);
    expect((await user.get(path)).status).toBe(401);
    expect((await user.get(stats)).status).toBe(401);
    expect(Object.keys((await user.get(charts)).body.data)).toEqual([]);
    expect((await viewer.get(stats)).body.pageviews).toBe(1);
    expect((await admin.post(grants, { action: 'remove', teamId: c.id })).status).toBe(200);
    expect((await viewer.get(stats)).status).toBe(401);
    expect((await admin.post(grants, { action: 'add', teamId: b.id })).status).toBe(200);
    expect((await admin.del(`/api/teams/${b.id}`)).status).toBe(200);
    expect((await admin.get(grants)).body.shared).toEqual([]);
    expect((await admin.get(stats)).body.pageviews).toBe(1);
    const [add, transfer] = await Promise.all([
      admin.post(grants, { action: 'add', teamId: c.id }),
      admin.post(`${path}/transfer`, { userId: seed.admin.id }),
    ]);
    expect([200, 403]).toContain(add.status);
    expect(transfer.status).toBe(200);
    expect((await viewer.get(stats)).status).toBe(401);
    expect((await admin.post(`${path}/transfer`, { teamId: source.id })).status).toBe(200);
    expect((await admin.get(grants)).body.shared).toEqual([]);
  } finally {
    await admin.del(path);
    for (const team of [source, b, c]) await deleteTeam(admin, team.id);
  }
});
