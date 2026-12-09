import { NextResponse } from "next/server";
import { listRecoveryCasesPublic } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const cases = listRecoveryCasesPublic();
    return NextResponse.json({ cases });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load recovery cases" },
      { status: 500 }
    );
  }
}
