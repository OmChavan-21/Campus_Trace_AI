import { NextRequest, NextResponse } from "next/server";
import { updateHandoverStatus } from "@/lib/db";
import type { HandoverStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const VALID_STATUSES = new Set<HandoverStatus>([
  "pending_investigation",
  "awaiting_verification",
  "verified_ready_for_pickup",
  "handed_over",
]);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ matchId: string }> }
) {
  try {
    const { matchId } = await context.params;
    const body = (await req.json()) as {
      handoverStatus?: string;
      custodyLocation?: string;
      notes?: string;
    };

    if (!body.handoverStatus || !VALID_STATUSES.has(body.handoverStatus as HandoverStatus)) {
      return NextResponse.json(
        { error: "Invalid handoverStatus." },
        { status: 400 }
      );
    }

    const recoveryCase = updateHandoverStatus({
      matchId,
      handoverStatus: body.handoverStatus as HandoverStatus,
      custodyLocation: body.custodyLocation,
      notes: body.notes,
    });

    return NextResponse.json({ recoveryCase });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update handover status";
    const status = message.toLowerCase().includes("verification required") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
