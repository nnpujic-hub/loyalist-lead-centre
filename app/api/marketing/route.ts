import { jsonError } from "@/lib/errors";
import { createMarketing, listMarketing } from "@/lib/marketing";
import { requireSession } from "@/lib/require-session";

const FALLBACK = "Marketing relationships could not complete that. Try again in a moment.";

export async function GET() {
  try {
    await requireSession();
    return Response.json(await listMarketing());
  } catch (error) {
    return jsonError(error, FALLBACK);
  }
}

export async function POST(request: Request) {
  try {
    await requireSession();
    const body = await request.json().catch(() => null);
    const payload = await createMarketing(body);
    return Response.json(payload, { status: 201 });
  } catch (error) {
    return jsonError(error, FALLBACK);
  }
}
