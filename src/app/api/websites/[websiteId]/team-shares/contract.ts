import { z } from 'zod';
import { defineOperation } from '@/openapi/operation';
import { changeTeamShare } from './schema';

const path = '/api/websites/{websiteId}/team-shares';
const requestParams = { path: z.object({ websiteId: z.uuid() }) };
const teams = z.array(z.object({ id: z.uuid(), name: z.string() }));

export const operations = [
  defineOperation({
    path,
    method: 'get',
    audience: 'internal',
    auth: 'bearer',
    operation: {
      operationId: 'getWebsiteTeamShares',
      summary: 'List current and eligible read-only teams',
      requestParams,
      responses: {
        200: {
          description: 'Teams',
          content: {
            'application/json': { schema: z.object({ shared: teams, available: teams }) },
          },
        },
      },
    },
  }),
  defineOperation({
    path,
    method: 'post',
    audience: 'internal',
    auth: 'bearer',
    operation: {
      operationId: 'changeWebsiteTeamShare',
      summary: 'Grant or revoke read-only team access',
      requestParams,
      requestBody: { required: true, content: { 'application/json': { schema: changeTeamShare } } },
      responses: { 200: { description: 'Access updated' } },
    },
  }),
];
