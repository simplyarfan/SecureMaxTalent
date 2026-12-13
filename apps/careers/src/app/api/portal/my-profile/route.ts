import { NextResponse } from "next/server";
import { getSession } from "@/lib/portal-auth";
import prisma from "@/lib/db";
import { DETAIL_ERRORS, MAX_LOCATION_LENGTH, MIN_LOCATION_LENGTH } from "@/lib/applicant-details";
import { compactPhone, isInternationalPhone } from "@/lib/phone";

// GET /api/portal/my-profile - Get the user's complete profile
export async function GET() {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const account = await prisma.candidateAccount.findUnique({
      where: { id: session.accountId },
      include: {
        education: {
          orderBy: { endDate: "desc" },
        },
        experience: {
          orderBy: { endDate: "desc" },
        },
        certifications: {
          orderBy: { issueDate: "desc" },
        },
      },
    });

    if (!account) {
      return NextResponse.json(
        { success: false, error: "Account not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        id: account.id,
        email: account.email,
        fullName: account.fullName,
        phone: account.phone,
        avatarUrl: account.avatarUrl,
        isEmailVerified: account.isEmailVerified,
        // Profile fields
        location: account.location,
        linkedinUrl: account.linkedinUrl,
        portfolioUrl: account.portfolioUrl,
        skills: account.skills,
        experienceYears: account.experienceYears,
        currentTitle: account.currentTitle,
        currentCompany: account.currentCompany,
        summary: account.summary,
        // CV fields
        resumeUrl: account.resumeUrl,
        resumeFileName: account.resumeFileName,
        // Related data
        education: account.education,
        experience: account.experience,
        certifications: account.certifications,
      },
    });
  } catch (error) {
    console.error("Error fetching profile:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch profile" },
      { status: 500 }
    );
  }
}

// PATCH /api/portal/my-profile - Update the user's profile
export async function PATCH(request: Request) {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const {
      fullName,
      phone,
      location,
      linkedinUrl,
      portfolioUrl,
      skills,
      experienceYears,
      currentTitle,
      currentCompany,
      summary,
    } = body;

    // Links show up as clickable links for the hiring team, so only plain web links are kept
    for (const link of [linkedinUrl, portfolioUrl]) {
      if (link && (typeof link !== "string" || !/^https?:\/\/\S+$/i.test(link.trim()))) {
        return NextResponse.json(
          { success: false, error: "Links must start with https://" },
          { status: 400 }
        );
      }
    }

    // Phone and location follow the same rules as the apply form
    if (phone !== undefined && phone !== null && phone !== "") {
      if (typeof phone !== "string" || !isInternationalPhone(compactPhone(phone))) {
        return NextResponse.json({ success: false, error: "Please enter a valid phone number" }, { status: 400 });
      }
    }
    if (location !== undefined && location !== null && location !== "") {
      if (typeof location !== "string" || location.trim().length < MIN_LOCATION_LENGTH || location.trim().length > MAX_LOCATION_LENGTH) {
        return NextResponse.json({ success: false, error: DETAIL_ERRORS.location }, { status: 400 });
      }
    }

    // Validate full name if provided
    if (fullName !== undefined && !fullName.trim()) {
      return NextResponse.json(
        { success: false, error: "Full name is required" },
        { status: 400 }
      );
    }

    // Build update data object
    const updateData: Record<string, unknown> = {};

    if (fullName !== undefined) updateData.fullName = fullName.trim();
    if (phone !== undefined) updateData.phone = phone ? compactPhone(phone) : null;
    if (location !== undefined) updateData.location = location ? location.trim() : null;
    if (linkedinUrl !== undefined) updateData.linkedinUrl = linkedinUrl || null;
    if (portfolioUrl !== undefined) updateData.portfolioUrl = portfolioUrl || null;
    if (skills !== undefined) updateData.skills = Array.isArray(skills) ? skills : [];
    if (experienceYears !== undefined) updateData.experienceYears = experienceYears ? parseInt(experienceYears, 10) : null;
    if (currentTitle !== undefined) updateData.currentTitle = currentTitle || null;
    if (currentCompany !== undefined) updateData.currentCompany = currentCompany || null;
    if (summary !== undefined) updateData.summary = summary || null;

    const account = await prisma.candidateAccount.update({
      where: { id: session.accountId },
      data: updateData,
      include: {
        education: {
          orderBy: { endDate: "desc" },
        },
        experience: {
          orderBy: { endDate: "desc" },
        },
        certifications: {
          orderBy: { issueDate: "desc" },
        },
      },
    });

    // Sync profile data to Candidate record for HR visibility
    // Get the company (single-company setup)
    const company = await prisma.company.findFirst();
    if (company) {
      try {
        // Check if Candidate record exists - first by accountId, then by email (unique constraint)
        let existingCandidate = await prisma.candidate.findFirst({
          where: {
            accountId: session.accountId,
            companyId: company.id,
          },
        });

        // If not found by accountId, check by email (may exist from HR adding manually)
        if (!existingCandidate) {
          existingCandidate = await prisma.candidate.findFirst({
            where: {
              email: account.email.toLowerCase(),
              companyId: company.id,
            },
          });
        }

        const candidateData = {
          fullName: account.fullName,
          email: account.email,
          phone: account.phone,
          location: account.location,
          linkedinUrl: account.linkedinUrl,
          portfolioUrl: account.portfolioUrl,
          skills: account.skills || [],
          experienceYears: account.experienceYears,
          currentTitle: account.currentTitle,
          currentCompany: account.currentCompany,
          summary: account.summary,
          resumeUrl: account.resumeUrl,
          resumeFileName: account.resumeFileName,
          accountId: session.accountId, // Link to the CandidateAccount
        };

        if (existingCandidate) {
          // Update existing Candidate record
          await prisma.candidate.update({
            where: { id: existingCandidate.id },
            data: candidateData,
          });
        } else {
          // Create new Candidate record in the talent pool
          await prisma.candidate.create({
            data: {
              ...candidateData,
              companyId: company.id,
              source: "CAREERS_PORTAL",
            },
          });
        }
      } catch (syncError) {
        // Log but don't fail the profile update if Candidate sync fails
        console.error("Error syncing to Candidate record:", syncError);
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        id: account.id,
        email: account.email,
        fullName: account.fullName,
        phone: account.phone,
        avatarUrl: account.avatarUrl,
        isEmailVerified: account.isEmailVerified,
        location: account.location,
        linkedinUrl: account.linkedinUrl,
        portfolioUrl: account.portfolioUrl,
        skills: account.skills,
        experienceYears: account.experienceYears,
        currentTitle: account.currentTitle,
        currentCompany: account.currentCompany,
        summary: account.summary,
        resumeUrl: account.resumeUrl,
        resumeFileName: account.resumeFileName,
        education: account.education,
        experience: account.experience,
        certifications: account.certifications,
      },
    });
  } catch (error) {
    console.error("Error updating profile:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update profile" },
      { status: 500 }
    );
  }
}
