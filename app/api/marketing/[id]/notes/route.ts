import { jsonError } from "@/lib/errors";
import { addMarketingNote } from "@/lib/marketing";
import { requireSession } from "@/lib/require-session";

const FALLBACK = "Marketing relationships could not complete that. Try again in a moment.";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireSession();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    return Response.json(await addMarketingNote(id, body));
  } catch (error) {
    return jsonError(error, FALLBACK);
  }
}
