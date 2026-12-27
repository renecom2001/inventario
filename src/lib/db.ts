import pg from "pg";

// numeric y bigint llegan como texto; aquí todos caben en un número de JavaScript.
pg.types.setTypeParser(pg.types.builtins.INT8, Number);
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number);
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

const globalForPool = globalThis as unknown as { scaneoPool?: pg.Pool };

export function pool(): pg.Pool {
  if (!globalForPool.scaneoPool) {
    if (!process.env.DATABASE_URL) throw new Error("Falta DATABASE_URL");
    globalForPool.scaneoPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
    globalForPool.scaneoPool.on("error", (error) => console.error("Conexión inactiva perdida:", error.message));
  }
  return globalForPool.scaneoPool;
}

export async function rows<T extends pg.QueryResultRow>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await pool().query<T>(sql, params)).rows;
}

export async function transaction<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
