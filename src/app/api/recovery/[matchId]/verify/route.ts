import { NextRequest, NextResponse } from "next/server";
import { submitVerificationAttempt } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ matchId: string }> }
) {
  try {
    const { matchId } = await context.params;
    const body = (await req.json()) as {
      claimantName?: string;
      answers?: Record<string, string>;
    };

    if (!body.answers || typeof body.answers !== "object") {
      return NextResponse.json(
        { error: "Verification answers are required." },
        { status: 400 }
      );
    }

    const result = submitVerificationAttempt({
      matchId,
      claimantName: body.claimantName || "Claimant",
      answers: body.answers,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to verify ownership",
      },
      { status: 400 }
    );
  }
}
