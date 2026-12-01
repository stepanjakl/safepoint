import 'server-only';

import { z } from 'zod';

export const FILE_ID = /^[\w-]+$/;

export const READ_ID = /^[\w-]{1,80}$/;
export const readIdSchema = z.string().regex(READ_ID);

export const runIdSchema = z.string().regex(READ_ID);

export const RULEBOOK_ID = /^[0-9a-f]{12}$/;
export const rulebookIdSchema = z.string().regex(RULEBOOK_ID);
