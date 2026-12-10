/** Fields commonly attached to thrown errors: Postgres error codes and HTTP statuses. */
export interface ErrorFields {
  message?: string;
  code?: string;
  status?: number;
  statusCode?: number;
}

/** Reads the common error fields from anything thrown, without assuming it is an Error. */
export function errorFields(err: unknown): ErrorFields {
  return err !== null && typeof err === 'object' ? (err as ErrorFields) : {};
}

/** Message of anything thrown, for logs and responses. */
export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** An Error carrying the HTTP status a route should respond with. */
export function httpError(message: string, statusCode: number): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode });
}
