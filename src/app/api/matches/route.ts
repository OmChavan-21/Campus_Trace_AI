import { NextResponse } from "next/server";
import { listMatchesWithItems, runMatchingEngine } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const matches = listMatchesWithItems();
    return NextResponse.json({ matches });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load matches" },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const updatedCount = runMatchingEngine();
    const matches = listMatchesWithItems();
    return NextResponse.json({ updatedCount, matches });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to run matching engine" },
      { status: 500 }
    );
  }
}
