import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { cacheDelete, CACHE_KEYS, invalidateCandidateLists } from "@/lib/redis";
import { deliverOfferEmail, offerSubject, renderOfferEmail } from "@/lib/offer-email";
import type { OfferStatus, Prisma } from "@prisma/client";

type RouteParams = { params: Promise<{ id: string }> };

const MAX_TEXT = 2000;
const MAX_SHORT_TEXT = 200;
const DEFAULT_CURRENCY = "SAR";
const CURRENCY = /^[A-Z]{3}$/;
// Applications that can receive an offer
const OFFERABLE = new Set(["SCREENING", "INTERVIEW", "OFFER"]);
// What a recruiter can record after the candidate replies
const RESPONSES = new Set<OfferStatus>(["ACCEPTED", "DECLINED"]);

const OFFER_SELECT = {
  id: true,
  salary: true,
  currency: true,
  startDate: true,
  acceptanceDeadline: true,
  benefitsSummary: true,
  workLocation: true,
  additionalNotes: true,
  status: true,
  sentAt: true,
  respondedAt: true,
  updatedAt: true,
} satisfies Prisma.OfferSelect;

/** The application, only if it belongs to the user's company. */
async function findApplication(id: string, companyId: string) {
  const application = await prisma.application.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      jobId: true,
      candidateId: true,
      job: { select: { title: true, companyId: true, company: { select: { name: true } } } },
      candidate: { select: { fullName: true, email: true } },
      guestApplicant: { select: { fullName: true, email: true } },
      offer: { select: OFFER_SELECT },
    },
  });
  if (!application || application.job.companyId !== companyId) return null;
  return application;
}

function notFound() {
  return NextResponse.json({ success: false, error: "Application not found" }, { status: 404 });
}

function badRequest(error: string) {
  return NextResponse.json({ success: false, error }, { status: 400 });
}

function text(value: unknown, max: number): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string") throw new Error("Invalid text");
  const trimmed = value.trim();
  if (trimmed.length > max) throw new Error(`Keep text under ${max} characters`);
  return trimmed || null;
}

function date(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string") throw new Error("Invalid date");
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw new Error("Invalid date");
  return d;
}

function salary(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(/,/g, ""));
  if (!Number.isFinite(n) || n < 0 || n > 1e10) throw new Error("Salary must be a positive number");
  return n.toFixed(2);
}

// GET /api/applications/[id]/offer - The offer for this application, if any
export async function GET(_request: Request, { params }: RouteParams) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const application = await findApplication(id, user.companyId);
  if (!application) return notFound();
  return NextResponse.json({ success: true, data: application.offer });
}

// PUT /api/applications/[id]/offer - Save the offer details (draft)
export async function PUT(request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (user.role === "HIRING_MANAGER") {
      return NextResponse.json({ success: false, error: "Only recruiters and admins can make offers" }, { status: 403 });
    }

    const { id } = await params;
    const application = await findApplication(id, user.companyId);
    if (!application) return notFound();
    if (!OFFERABLE.has(application.status)) {
      return badRequest("Offers can only be made to people in Screening, Interview or Offer");
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    let data: Prisma.OfferUncheckedUpdateInput;
    try {
      const currency = typeof body.currency === "string" ? body.currency.toUpperCase() : undefined;
      if (currency !== undefined && !CURRENCY.test(currency)) throw new Error("Currency must be a 3-letter code like SAR");
      data = {
        salary: salary(body.salary),
        currency,
        startDate: date(body.startDate),
        acceptanceDeadline: date(body.acceptanceDeadline),
        workLocation: text(body.workLocation, MAX_SHORT_TEXT),
        benefitsSummary: text(body.benefitsSummary, MAX_TEXT),
        additionalNotes: text(body.additionalNotes, MAX_TEXT),
      };
    } catch (err) {
      return badRequest(err instanceof Error ? err.message : "Invalid offer details");
    }

    const offer = await prisma.offer.upsert({
      where: { applicationId: id },
      create: {
        ...(data as Omit<Prisma.OfferUncheckedCreateInput, "applicationId">),
        currency: (data.currency as string | undefined) ?? DEFAULT_CURRENCY,
        applicationId: id,
        createdById: user.id,
      },
      update: data,
      select: OFFER_SELECT,
    });

    return NextResponse.json({ success: true, data: offer });
  } catch (error) {
    console.error("Error saving offer:", error);
    return NextResponse.json({ success: false, error: "Failed to save the offer" }, { status: 500 });
  }
}

// POST /api/applications/[id]/offer - Email the saved offer to the candidate
// and move the application to the Offer stage
export async function POST(_request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (user.role === "HIRING_MANAGER") {
      return NextResponse.json({ success: false, error: "Only recruiters and admins can send offers" }, { status: 403 });
    }

    const { id } = await params;
    const application = await findApplication(id, user.companyId);
    if (!application) return notFound();
    const offer = application.offer;
    if (!offer) return badRequest("Save the offer details first");
    if (!OFFERABLE.has(application.status)) {
      return badRequest("Offers can only be sent to people in Screening, Interview or Offer");
    }

    const person = application.candidate ?? application.guestApplicant;
    if (!person?.email) return badRequest("This candidate has no email address");

    const details = {
      candidateName: person.fullName,
      jobTitle: application.job.title,
      companyName: application.job.company.name,
      senderName: user.fullName ?? "The hiring team",
      salary: offer.salary ? offer.salary.toString() : null,
      currency: offer.currency,
      startDate: offer.startDate,
      acceptanceDeadline: offer.acceptanceDeadline,
      workLocation: offer.workLocation,
      benefitsSummary: offer.benefitsSummary,
      additionalNotes: offer.additionalNotes,
    };
    const subject = offerSubject(details);
    const html = renderOfferEmail(details);

    let sent: Awaited<ReturnType<typeof deliverOfferEmail>>;
    try {
      sent = await deliverOfferEmail({ userId: user.id, to: person.email, subject, html });
    } catch (err) {
      console.error("Offer email failed:", err);
      return NextResponse.json(
        {
          success: false,
          error: "The offer email couldn't be sent. Connect your Microsoft account in Settings, or ask an admin to set up system email.",
        },
        { status: 502 }
      );
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.offer.update({
        where: { id: offer.id },
        data: { status: "SENT", sentAt: now, respondedAt: null },
        select: OFFER_SELECT,
      });
      if (application.status !== "OFFER") {
        await tx.application.update({ where: { id }, data: { status: "OFFER" } });
      }
      await tx.activity.create({
        data: {
          applicationId: id,
          userId: user.id,
          action: "OFFER_SENT",
          entityType: "APPLICATION",
          entityId: id,
          metadata: { offerId: offer.id, via: sent.via, oldStatus: application.status, newStatus: "OFFER" },
        },
      });
      await tx.emailLog.create({
        data: {
          sentById: user.id,
          senderEmail: user.email,
          candidateId: application.candidateId,
          applicationId: id,
          templateType: "OFFER",
          subject,
          body: html,
          recipientEmail: person.email,
          ccEmails: [],
          bccEmails: [],
          microsoftMessageId: sent.messageId,
        },
      });
      return saved;
    });

    cacheDelete(CACHE_KEYS.job(application.jobId), `${CACHE_KEYS.jobs(user.companyId)}*`).catch(() => {});
    invalidateCandidateLists(user.companyId).catch(() => {});

    return NextResponse.json({ success: true, data: updated, sentVia: sent.via });
  } catch (error) {
    console.error("Error sending offer:", error);
    return NextResponse.json({ success: false, error: "Failed to send the offer" }, { status: 500 });
  }
}

// PATCH /api/applications/[id]/offer - Record the candidate's answer ({ status: "ACCEPTED" | "DECLINED" })
export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const application = await findApplication(id, user.companyId);
    if (!application) return notFound();
    if (!application.offer) return badRequest("There is no offer for this application");

    const body = (await request.json().catch(() => ({}))) as { status?: unknown };
    const status = body.status as OfferStatus;
    if (!RESPONSES.has(status)) return badRequest("Status must be ACCEPTED or DECLINED");

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.offer.update({
        where: { id: application.offer!.id },
        data: { status, respondedAt: new Date() },
        select: OFFER_SELECT,
      });
      await tx.activity.create({
        data: {
          applicationId: id,
          userId: user.id,
          action: status === "ACCEPTED" ? "OFFER_ACCEPTED" : "OFFER_DECLINED",
          entityType: "APPLICATION",
          entityId: id,
          metadata: { offerId: saved.id },
        },
      });
      return saved;
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("Error updating offer:", error);
    return NextResponse.json({ success: false, error: "Failed to update the offer" }, { status: 500 });
  }
}
