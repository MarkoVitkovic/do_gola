export class AppError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

interface DbError {
  readonly message: string;
  readonly code?: string;
}

interface DbResult {
  readonly data: unknown;
  readonly error: DbError | null;
}

function fail(context: string, error: DbError): never {
  throw new Error(`${context}: ${error.message} (${error.code ?? "?"})`);
}

/** Data that must exist. Raw DB errors never reach the client; they are logged server-side. */
export function ensure<R extends DbResult>(result: R, context: string): NonNullable<R["data"]> {
  if (result.error) fail(context, result.error);
  if (result.data === null || result.data === undefined) throw new Error(`${context}: no data`);
  return result.data as NonNullable<R["data"]>;
}

/** For maybeSingle() lookups where "not found" is a valid answer. */
export function ensureMaybe<R extends DbResult>(result: R, context: string): NonNullable<R["data"]> | null {
  if (result.error) fail(context, result.error);
  return (result.data ?? null) as NonNullable<R["data"]> | null;
}

const PAGE_SIZE = 1000;

/**
 * Reads every row of a query that may exceed PostgREST's row cap (1000 by default), which would
 * otherwise truncate results silently. `page` must apply a stable order and the given range.
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ readonly data: T[] | null; readonly error: DbError | null }>,
  context: string,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const result = await page(from, from + PAGE_SIZE - 1);
    if (result.error) fail(context, result.error);
    const data = result.data ?? [];
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

/** For writes that return no rows. */
export function ensureOk(result: { readonly error: DbError | null }, context: string): void {
  if (result.error) fail(context, result.error);
}
