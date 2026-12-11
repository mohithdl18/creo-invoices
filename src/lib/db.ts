import postgres from 'postgres';

const url = process.env.DATABASE_URL;
const local = !url || /localhost|127\.0\.0\.1/.test(url);

declare global { var __sql: postgres.Sql | undefined }

// One shared pool (reused across hot reloads). NUMERIC columns come back as strings.
export const sql: postgres.Sql =
  globalThis.__sql ??
  postgres(url ?? 'postgres://localhost/creo', {
    ssl: local ? false : 'require',
    max: 5,
    prepare: false, // works with Supabase / Neon poolers
    onnotice: () => {},
    types: { date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x } },
  });
if (process.env.NODE_ENV !== 'production') globalThis.__sql = sql;
