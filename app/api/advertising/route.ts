import { createAdvertising, listAdvertising } from "@/lib/advertising";
import { jsonError } from "@/lib/errors";
import { requireSession } from "@/lib/require-session";

const FALLBACK = "Advertising could not complete that. Try again in a moment.";

export async function GET() {
  try {
    await requireSession();
    return Response.json(await listAdvertising());
  } catch (error) {
    return jsonError(error, FALLBACK);
  }
}

export async function POST(request: Request) {
  try {
    await requireSession();
    const body = await request.json().catch(() => null);
    const payload = await createAdvertising(body);
    return Response.json(payload, { status: 201 });
  } catch (error) {
    return jsonError(error, FALLBACK);
  }
}
