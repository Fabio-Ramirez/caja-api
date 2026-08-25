export class HttpError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function notFound(msg = 'No encontrado'): HttpError {
  return new HttpError(404, msg);
}

export function badRequest(msg: string, details?: unknown): HttpError {
  return new HttpError(400, msg, details);
}

export function conflict(msg: string): HttpError {
  return new HttpError(409, msg);
}
