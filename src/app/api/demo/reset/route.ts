import { NextResponse } from "next/server";
import { resetDemoDatabase } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const summary = resetDemoDatabase();
    return NextResponse.json({
      message: "Demo dataset restored and matching engine executed.",
      summary,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to reset demo data" },
      { status: 500 }
    );
  }
}
