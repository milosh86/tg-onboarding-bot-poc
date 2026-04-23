// ============================================================================
// Database connection setup with Drizzle ORM + postgres.js.
// ============================================================================

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { config } from '../config.js';
import * as schema from './schema.js';

export const createDb = () => {
    const client = postgres(config.database.url());
    return drizzle(client, { schema });
};

export type Db = ReturnType<typeof createDb>;

export { daoProposalState, userDaos, userWallets } from './schema.js';
