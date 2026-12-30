import { z } from 'zod';

export const changeTeamShare = z.strictObject({
  teamId: z.uuid(),
  action: z.enum(['add', 'remove']),
});
