import { NextRequest, NextResponse } from "next/server";
import { runInvestigationWorkflow } from "@/lib/agents/orchestrator";
import {
  getLatestInvestigation,
  getMatchWithItemsById,
  listMatchesWithItems,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const matchId = req.nextUrl.searchParams.get("matchId");
    const matches = listMatchesWithItems();
    const defaultActiveMatch =
      matches.find(
        (m) => m.id === "M-LOST-101-FOUND-201" && m.status === "potential"
      ) ||
      matches.find((m) => m.status === "potential") ||
      matches.find(
        (m) => m.status !== "recovered" && m.handover_status !== "handed_over"
      ) ||
      matches[0] ||
      null;
    const selectedMatch = matchId
      ? getMatchWithItemsById(matchId)
      : defaultActiveMatch;
    const investigation = selectedMatch
      ? getLatestInvestigation(selectedMatch.id)
      : null;

    return NextResponse.json({
      matches,
      selectedMatch,
      investigation,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load investigations" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { matchId?: string };
    const matchId = body.matchId?.trim();
    if (!matchId) {
      return NextResponse.json(
        { error: "matchId is required to run an investigation." },
        { status: 400 }
      );
    }

    const investigation = await runInvestigationWorkflow(matchId);
    const match = getMatchWithItemsById(matchId);
    return NextResponse.json({ investigation, match });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to execute multi-agent investigation",
      },
      { status: 500 }
    );
  }
}
