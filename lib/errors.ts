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

/** For writes that return no rows. */
export function ensureOk(result: { readonly error: DbError | null }, context: string): void {
  if (result.error) fail(context, result.error);
}
