export class LeadError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "LeadError";
    this.status = status;
  }
}

const RECORD_ID = /^rec[A-Za-z0-9]{14}$/;

export function isRecordId(id: string): boolean {
  return RECORD_ID.test(id);
}

export function assertRecordId(id: string): void {
  if (!isRecordId(id)) {
    throw new LeadError("That lead could not be found.", 404);
  }
}

export function assertMarketingRecordId(id: string): void {
  if (!isRecordId(id)) {
    throw new LeadError("That relationship could not be found.", 404);
  }
}

export function jsonError(
  error: unknown,
  fallback = "The lead desk could not complete that. Try again in a moment.",
): Response {
  if (error instanceof LeadError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  console.error(error);
  return Response.json({ error: fallback }, { status: 500 });
}
