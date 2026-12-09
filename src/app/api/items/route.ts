import { NextRequest, NextResponse } from "next/server";
import { createItem, listPublicItems } from "@/lib/db";
import type { ItemCategory, ReportType } from "@/lib/types";
import { saveUploadedImage } from "@/lib/uploads";

export const dynamic = "force-dynamic";

const VALID_CATEGORIES = new Set<ItemCategory>([
  "Wallet & IDs",
  "Electronics",
  "Keys & Access",
  "Bags & Backpacks",
  "Bottles & Accessories",
  "Books & Academics",
  "Eyewear & Apparel",
  "Other",
]);

export async function GET(req: NextRequest) {
  try {
    const typeParam = req.nextUrl.searchParams.get("type");
    const reportType: ReportType | undefined =
      typeParam === "lost" || typeParam === "found" ? typeParam : undefined;
    const items = listPublicItems(reportType);
    return NextResponse.json({ items });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load items" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let reportType = "";
    let title = "";
    let category = "";
    let description = "";
    let location = "";
    let occurredAt = "";
    let reporterName = "";
    let reporterContact = "";
    let privateSecret = "";
    let imageUrl: string | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      reportType = String(formData.get("report_type") || "");
      title = String(formData.get("title") || "");
      category = String(formData.get("category") || "");
      description = String(formData.get("description") || "");
      location = String(formData.get("location") || "");
      occurredAt = String(formData.get("occurred_at") || "");
      reporterName = String(formData.get("reporter_name") || "");
      reporterContact = String(formData.get("reporter_contact") || "");
      privateSecret = String(formData.get("private_secret") || "");

      const file = formData.get("image");
      if (file instanceof File && file.size > 0) {
        if (file.size > 8 * 1024 * 1024) {
          return NextResponse.json(
            { error: "Uploaded image must be smaller than 8 MB." },
            { status: 400 }
          );
        }
        imageUrl = await saveUploadedImage(file);
      }
    } else {
      const body = (await req.json()) as Record<string, unknown>;
      reportType = String(body.report_type || "");
      title = String(body.title || "");
      category = String(body.category || "");
      description = String(body.description || "");
      location = String(body.location || "");
      occurredAt = String(body.occurred_at || "");
      reporterName = String(body.reporter_name || "");
      reporterContact = String(body.reporter_contact || "");
      privateSecret = String(body.private_secret || "");
      imageUrl = body.image_url ? String(body.image_url) : null;
    }

    if (reportType !== "lost" && reportType !== "found") {
      return NextResponse.json(
        { error: "report_type must be 'lost' or 'found'." },
        { status: 400 }
      );
    }

    if (!title.trim() || !description.trim() || !location.trim() || !occurredAt.trim()) {
      return NextResponse.json(
        { error: "Title, description, location, and date/time are required." },
        { status: 400 }
      );
    }

    const normalizedCategory: ItemCategory = VALID_CATEGORIES.has(
      category as ItemCategory
    )
      ? (category as ItemCategory)
      : "Other";

    const result = createItem({
      report_type: reportType,
      title,
      category: normalizedCategory,
      description,
      location,
      occurred_at: occurredAt,
      image_url: imageUrl,
      reporter_name: reporterName,
      reporter_contact: reporterContact,
      private_secret: privateSecret || null,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save report" },
      { status: 500 }
    );
  }
}
