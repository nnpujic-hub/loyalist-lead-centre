import { deleteAdvertising, getAdvertising, updateAdvertising } from "@/lib/advertising";
import { jsonError } from "@/lib/errors";
import { requireSession } from "@/lib/require-session";

const FALLBACK = "Advertising could not complete that. Try again in a moment.";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireSession();
    const { id } = await context.params;
    return Response.json(await getAdvertising(id));
  } catch (error) {
    return jsonError(error, FALLBACK);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireSession();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    return Response.json(await updateAdvertising(id, body));
  } catch (error) {
    return jsonError(error, FALLBACK);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireSession();
    const { id } = await context.params;
    await deleteAdvertising(id);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error, FALLBACK);
  }
}
