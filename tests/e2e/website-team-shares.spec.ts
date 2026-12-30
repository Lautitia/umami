import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { authHeaders, deleteTeam, deleteUser, loginPage, loginViaApi } from './helpers';

test('manage read-only website access from the owning team', async ({ page, browser, request }) => {
  const admin = await loginPage(page, request);
  const headers = authHeaders(admin);
  const suffix = randomUUID().slice(0, 8);
  const username = `recipient-${suffix}`;
  const password = randomUUID();
  const account = await request.post('/api/users', {
    headers,
    data: { username, password, role: 'user' },
  });
  expect(account.ok()).toBeTruthy();
  const { id: userId } = await account.json();
  const reader = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const teams: string[] = [];
  try {
    const auth = await loginViaApi(request, username, password);
    await reader.addInitScript(
      token => localStorage.setItem('umami.auth', JSON.stringify(token)),
      auth.token,
    );
    for (const [name, owner] of [
      ['Source', admin],
      ['Receiver', auth],
    ] as const) {
      const response = await request.post('/api/teams', {
        headers: authHeaders(owner),
        data: { name: `${name}-${suffix}` },
      });
      expect(response.ok()).toBeTruthy();
      teams.push((await response.json())[0].id);
    }
    const [a, b] = teams;
    const name = `Analytics-${suffix}`;
    const site = await request.post('/api/websites', {
      headers,
      data: { teamId: a, name, domain: 'shared.example.com' },
    });
    expect(site.ok()).toBeTruthy();
    const { id } = await site.json();
    await page.goto(`/teams/${a}/websites/${id}/settings?locale=en-US`);
    const panel = page.getByTestId('website-team-shares');
    await panel.getByText('Select a team').click();
    await page.getByRole('option', { name: `Receiver-${suffix}` }).click();
    await panel.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(panel.getByText('View only')).toBeVisible();
    await page.reload();
    await expect(panel.getByText(`Receiver-${suffix}`)).toBeVisible();

    const list = `/teams/${b}/websites`;
    await reader.goto(`${list}?locale=zh-CN`);
    await expect(reader.getByText('共享 · 只读')).toBeVisible();
    await expect(reader.getByTestId('link-button-edit')).toHaveCount(0);
    const stats = reader.waitForResponse(
      response => new URL(response.url()).pathname === `/api/websites/${id}/stats`,
    );
    await reader.getByRole('link', { name }).click();
    expect((await stats).status()).toBe(200);
    await expect(reader).toHaveURL(new RegExp(`${list}/${id}`));
    await expect(reader.getByText('共享 · 只读')).toBeVisible();
    await expect(reader.locator('a[href$="/settings"]').filter({ hasText: '编辑' })).toHaveCount(0);
    await reader.goto(`${list}/${id}/settings`);
    await expect(reader.getByText('共享 · 只读')).toBeVisible();
    await expect(reader.getByTestId('input-name')).toHaveCount(0);
    await panel.getByRole('button', { name: 'Remove' }).click();
    await page.getByTestId('button-confirm').click();
    await expect(panel.getByText('View only')).toHaveCount(0);
    const refreshed = reader.waitForResponse(
      response => new URL(response.url()).pathname === `/api${list}`,
    );
    await reader.goto(list);
    expect((await refreshed).status()).toBe(200);
    await expect(reader.getByRole('link', { name })).toHaveCount(0);
  } finally {
    await reader.close();
    for (const teamId of teams) await deleteTeam(request, admin, teamId);
    await deleteUser(request, admin, userId);
  }
});
