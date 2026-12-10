import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { readTemplates, validateTemplates } from "@/lib/message-templates";

const EDITOR_ROLES = ["ADMIN", "RECRUITER"];

// GET /api/settings/templates - the company's email templates (defaults if none saved)
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const company = await prisma.company.findUnique({
    where: { id: user.companyId },
    select: { settings: true, name: true },
  });
  if (!company) return NextResponse.json({ success: false, error: "Company not found" }, { status: 404 });

  return NextResponse.json({
    success: true,
    data: { templates: readTemplates(company.settings), companyName: company.name },
  });
}

// PUT /api/settings/templates - replace the company's template list
export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  if (!EDITOR_ROLES.includes(user.role)) {
    return NextResponse.json({ success: false, error: "Only admins and recruiters can edit templates" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request body" }, { status: 400 });
  }

  const result = validateTemplates((body as { templates?: unknown } | null)?.templates);
  if (!result.ok) return NextResponse.json({ success: false, error: result.error }, { status: 400 });

  const saved = await prisma.$transaction(async (tx) => {
    const company = await tx.company.findUnique({ where: { id: user.companyId }, select: { settings: true } });
    if (!company) return null;
    const current = company.settings && typeof company.settings === "object" ? (company.settings as Prisma.JsonObject) : {};
    await tx.company.update({
      where: { id: user.companyId },
      data: { settings: { ...current, emailTemplates: result.templates as unknown as Prisma.JsonArray } },
    });
    await tx.activity.create({
      data: {
        entityType: "company",
        entityId: user.companyId,
        action: "EMAIL_TEMPLATES_UPDATED",
        userId: user.id,
        metadata: { count: result.templates.length },
      },
    });
    return result.templates;
  });

  if (!saved) return NextResponse.json({ success: false, error: "Company not found" }, { status: 404 });
  return NextResponse.json({ success: true, data: { templates: saved } });
}
