import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { randomUUID } from "crypto";

// Generate consistent UUIDs based on a seed for reproducibility
const generateUUID = () => randomUUID();

// POST /api/seed - Seed the database with test data
// WARNING: This endpoint is destructive and should only be used in development
export async function POST() {
  // Block in production environment
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { success: false, error: "Seed endpoint is disabled in production" },
      { status: 403 }
    );
  }

  try {
    // First, clear existing data in correct order (respect foreign keys)
    await prisma.candidateAssessment.deleteMany({});
    await prisma.assessment.deleteMany({});
    await prisma.candidateTag.deleteMany({});
    await prisma.tag.deleteMany({});
    await prisma.communityMember.deleteMany({});
    await prisma.community.deleteMany({});
    await prisma.attachment.deleteMany({});
    await prisma.activity.deleteMany({});
    await prisma.note.deleteMany({});
    await prisma.interview.deleteMany({});
    await prisma.application.deleteMany({});
    await prisma.candidate.deleteMany({});
    await prisma.job.deleteMany({});
    await prisma.user.deleteMany({});
    await prisma.company.deleteMany({});

    // Create company
    const company = await prisma.company.create({
      data: {
        name: "SecureMax",
        slug: "securemax",
        website: "https://securemaxtech.com",
        industry: "Technology",
        size: "100-500",
        location: "San Francisco, CA",
      },
    });

    // Create users
    const users = await Promise.all([
      prisma.user.create({
        data: {
          email: "sarah.johnson@securemaxtech.com",
          passwordHash: "hashed_password",
          fullName: "Sarah Johnson",
          role: "ADMIN",
          companyId: company.id,
        },
      }),
      prisma.user.create({
        data: {
          email: "usman.khan@securemaxtech.com",
          passwordHash: "hashed_password",
          fullName: "Usman Khan",
          role: "RECRUITER",
          companyId: company.id,
        },
      }),
      prisma.user.create({
        data: {
          email: "abed.alattar@securemaxtech.com",
          passwordHash: "hashed_password",
          fullName: "Abed Al Attar",
          role: "HIRING_MANAGER",
          companyId: company.id,
        },
      }),
    ]);

    // Create jobs
    const jobs = await Promise.all([
      prisma.job.create({
        data: {
          title: "Senior Frontend Developer",
          description: `We're looking for a Senior Frontend Developer to join our engineering team. You'll work on building modern web applications using React, TypeScript, and Next.js.

Key Responsibilities:
- Design and implement user interfaces for web applications
- Collaborate with designers and backend developers
- Write clean, maintainable code with proper testing
- Mentor junior developers
- Participate in code reviews and architectural decisions`,
          location: "San Francisco, CA",
          employmentType: "FULL_TIME",
          salaryMin: 150000,
          salaryMax: 200000,
          requirements: [
            "5+ years of experience with React",
            "Strong TypeScript skills",
            "Experience with Next.js",
            "Knowledge of modern CSS and design systems",
            "Experience with testing frameworks",
          ],
          benefits: [
            "Competitive salary",
            "Health, dental, and vision insurance",
            "401k matching",
            "Remote work options",
            "Unlimited PTO",
          ],
          department: "Engineering",
          status: "ACTIVE",
          companyId: company.id,
          createdById: users[0].id,
          publishedAt: new Date(),
        },
      }),
      prisma.job.create({
        data: {
          title: "Product Designer",
          description: `Join our design team to create beautiful and intuitive user experiences. You'll work closely with product managers and engineers to design features that delight our users.

Responsibilities:
- Create wireframes, prototypes, and high-fidelity designs
- Conduct user research and usability testing
- Develop and maintain design systems
- Collaborate with cross-functional teams`,
          location: "New York, NY",
          employmentType: "FULL_TIME",
          salaryMin: 120000,
          salaryMax: 160000,
          requirements: [
            "3+ years of product design experience",
            "Proficiency in Figma",
            "Strong portfolio showcasing UX/UI work",
            "Experience with design systems",
          ],
          benefits: [
            "Competitive salary",
            "Health benefits",
            "Stock options",
            "Learning budget",
          ],
          department: "Design",
          status: "ACTIVE",
          companyId: company.id,
          createdById: users[1].id,
          publishedAt: new Date(),
        },
      }),
      prisma.job.create({
        data: {
          title: "Backend Engineer",
          description: `We're looking for a Backend Engineer to help build and scale our APIs and services. You'll work with Node.js, PostgreSQL, and cloud infrastructure.`,
          location: "Remote",
          employmentType: "FULL_TIME",
          salaryMin: 140000,
          salaryMax: 180000,
          requirements: [
            "4+ years of backend development experience",
            "Experience with Node.js or Python",
            "Strong SQL skills",
            "Experience with cloud platforms (AWS/GCP)",
          ],
          benefits: [
            "Fully remote",
            "Competitive compensation",
            "Home office stipend",
          ],
          department: "Engineering",
          status: "ACTIVE",
          companyId: company.id,
          createdById: users[0].id,
          publishedAt: new Date(),
        },
      }),
      prisma.job.create({
        data: {
          title: "DevOps Engineer",
          description: `Seeking a DevOps Engineer to manage our cloud infrastructure and CI/CD pipelines.`,
          location: "San Francisco, CA",
          employmentType: "FULL_TIME",
          salaryMin: 160000,
          salaryMax: 200000,
          requirements: [
            "Experience with Kubernetes",
            "Strong Linux skills",
            "Experience with Terraform",
          ],
          benefits: ["Great benefits", "Equity"],
          department: "Engineering",
          status: "ACTIVE",
          companyId: company.id,
          createdById: users[2].id,
          publishedAt: new Date(),
        },
      }),
      prisma.job.create({
        data: {
          title: "Marketing Manager",
          description: `Lead our marketing efforts and help grow our brand presence.`,
          location: "New York, NY",
          employmentType: "FULL_TIME",
          salaryMin: 100000,
          salaryMax: 140000,
          requirements: [
            "5+ years marketing experience",
            "B2B SaaS experience preferred",
          ],
          benefits: ["Flexible hours", "Health benefits"],
          department: "Marketing",
          status: "ACTIVE",
          companyId: company.id,
          createdById: users[1].id,
          publishedAt: new Date(),
        },
      }),
    ]);

    // Create candidates
    const candidates = await Promise.all([
      prisma.candidate.create({
        data: {
          email: "alex.chen@email.com",
          phone: "+1 (555) 123-4567",
          fullName: "Alex Chen",
          location: "San Francisco, CA",
          skills: ["React", "TypeScript", "Node.js", "GraphQL", "PostgreSQL"],
          experienceYears: 6,
          currentTitle: "Senior Software Engineer",
          currentCompany: "TechCorp Inc.",
          source: "LinkedIn",
          companyId: company.id,
          linkedinUrl: "https://linkedin.com/in/alexchen",
        },
      }),
      prisma.candidate.create({
        data: {
          email: "sarah.miller@email.com",
          phone: "+1 (555) 234-5678",
          fullName: "Sarah Miller",
          location: "New York, NY",
          skills: ["Figma", "UI/UX", "Design Systems", "Prototyping", "User Research"],
          experienceYears: 5,
          currentTitle: "Product Designer",
          currentCompany: "DesignLab",
          source: "Referral",
          companyId: company.id,
        },
      }),
      prisma.candidate.create({
        data: {
          email: "michael.johnson@email.com",
          phone: "+1 (555) 345-6789",
          fullName: "Michael Johnson",
          location: "Austin, TX",
          skills: ["Python", "Django", "AWS", "Docker", "Kubernetes"],
          experienceYears: 7,
          currentTitle: "Staff Engineer",
          currentCompany: "CloudSystems",
          source: "Indeed",
          companyId: company.id,
        },
      }),
      prisma.candidate.create({
        data: {
          email: "emma.wilson@email.com",
          phone: "+1 (555) 456-7890",
          fullName: "Emma Wilson",
          location: "Seattle, WA",
          skills: ["React", "Vue.js", "CSS", "JavaScript", "Testing"],
          experienceYears: 4,
          currentTitle: "Frontend Developer",
          currentCompany: "WebWorks",
          source: "LinkedIn",
          companyId: company.id,
        },
      }),
      prisma.candidate.create({
        data: {
          email: "david.brown@email.com",
          phone: "+1 (555) 567-8901",
          fullName: "David Brown",
          location: "Chicago, IL",
          skills: ["Java", "Spring Boot", "Microservices", "SQL", "Redis"],
          experienceYears: 8,
          currentTitle: "Tech Lead",
          currentCompany: "FinTech Corp",
          source: "Referral",
          companyId: company.id,
        },
      }),
      prisma.candidate.create({
        data: {
          email: "lisa.taylor@email.com",
          phone: "+1 (555) 678-9012",
          fullName: "Lisa Taylor",
          location: "Denver, CO",
          skills: ["Terraform", "AWS", "CI/CD", "Linux", "Python"],
          experienceYears: 5,
          currentTitle: "DevOps Engineer",
          currentCompany: "InfraCo",
          source: "LinkedIn",
          companyId: company.id,
        },
      }),
      prisma.candidate.create({
        data: {
          email: "james.anderson@email.com",
          phone: "+1 (555) 789-0123",
          fullName: "James Anderson",
          location: "Boston, MA",
          skills: ["Digital Marketing", "SEO", "Content Strategy", "Analytics"],
          experienceYears: 6,
          currentTitle: "Marketing Director",
          currentCompany: "GrowthMedia",
          source: "Indeed",
          companyId: company.id,
        },
      }),
      prisma.candidate.create({
        data: {
          email: "jennifer.lee@email.com",
          phone: "+1 (555) 890-1234",
          fullName: "Jennifer Lee",
          location: "Los Angeles, CA",
          skills: ["React Native", "iOS", "Android", "TypeScript"],
          experienceYears: 4,
          currentTitle: "Mobile Developer",
          currentCompany: "AppFactory",
          source: "Referral",
          companyId: company.id,
        },
      }),
      prisma.candidate.create({
        data: {
          email: "robert.garcia@email.com",
          phone: "+1 (555) 901-2345",
          fullName: "Robert Garcia",
          location: "Miami, FL",
          skills: ["Go", "Rust", "Systems Programming", "Performance"],
          experienceYears: 9,
          currentTitle: "Principal Engineer",
          currentCompany: "PerformanceTech",
          source: "LinkedIn",
          companyId: company.id,
        },
      }),
      prisma.candidate.create({
        data: {
          email: "amanda.martinez@email.com",
          phone: "+1 (555) 012-3456",
          fullName: "Amanda Martinez",
          location: "Portland, OR",
          skills: ["UI Design", "Illustration", "Branding", "Figma"],
          experienceYears: 3,
          currentTitle: "UI Designer",
          currentCompany: "CreativeStudio",
          source: "Portfolio",
          companyId: company.id,
        },
      }),
    ]);

    // Create applications with different statuses
    const applications = await Promise.all([
      // Senior Frontend Developer applications
      prisma.application.create({
        data: {
          jobId: jobs[0].id, // Senior Frontend
          candidateId: candidates[0].id, // Alex Chen
          status: "INTERVIEW",
          source: "LINKEDIN",
        },
      }),
      prisma.application.create({
        data: {
          jobId: jobs[0].id, // Senior Frontend
          candidateId: candidates[3].id, // Emma Wilson
          status: "SCREENING",
          source: "LINKEDIN",
        },
      }),
      prisma.application.create({
        data: {
          jobId: jobs[0].id, // Senior Frontend
          candidateId: candidates[7].id, // Jennifer Lee
          status: "NEW",
          source: "REFERRAL",
        },
      }),
      // Product Designer applications
      prisma.application.create({
        data: {
          jobId: jobs[1].id, // Product Designer
          candidateId: candidates[1].id, // Sarah Miller
          status: "OFFER",
          source: "REFERRAL",
        },
      }),
      prisma.application.create({
        data: {
          jobId: jobs[1].id, // Product Designer
          candidateId: candidates[9].id, // Amanda Martinez
          status: "INTERVIEW",
          source: "DIRECT",
        },
      }),
      // Backend Engineer applications
      prisma.application.create({
        data: {
          jobId: jobs[2].id, // Backend Engineer
          candidateId: candidates[2].id, // Michael Johnson
          status: "HIRED",
          source: "INDEED",
        },
      }),
      prisma.application.create({
        data: {
          jobId: jobs[2].id, // Backend Engineer
          candidateId: candidates[4].id, // David Brown
          status: "SCREENING",
          source: "REFERRAL",
        },
      }),
      prisma.application.create({
        data: {
          jobId: jobs[2].id, // Backend Engineer
          candidateId: candidates[8].id, // Robert Garcia
          status: "NEW",
          source: "LINKEDIN",
        },
      }),
      // DevOps Engineer applications
      prisma.application.create({
        data: {
          jobId: jobs[3].id, // DevOps
          candidateId: candidates[5].id, // Lisa Taylor
          status: "INTERVIEW",
          source: "LINKEDIN",
        },
      }),
      prisma.application.create({
        data: {
          jobId: jobs[3].id, // DevOps
          candidateId: candidates[2].id, // Michael Johnson
          status: "SCREENING",
          source: "RECRUITER",
        },
      }),
      // Marketing Manager applications
      prisma.application.create({
        data: {
          jobId: jobs[4].id, // Marketing
          candidateId: candidates[6].id, // James Anderson
          status: "INTERVIEW",
          source: "INDEED",
        },
      }),
    ]);

    // Create interviews
    await Promise.all([
      prisma.interview.create({
        data: {
          applicationId: applications[0].id,
          interviewerId: users[0].id,
          type: "VIDEO",
          scheduledAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000), // 2 days from now
          durationMinutes: 60,
          status: "SCHEDULED",
          meetingUrl: "https://meet.google.com/abc-defg-hij",
        },
      }),
      prisma.interview.create({
        data: {
          applicationId: applications[3].id,
          interviewerId: users[1].id,
          type: "ONSITE",
          scheduledAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
          durationMinutes: 90,
          status: "SCHEDULED",
          location: "123 Main St, New York, NY",
        },
      }),
      prisma.interview.create({
        data: {
          applicationId: applications[4].id,
          interviewerId: users[2].id,
          type: "VIDEO",
          scheduledAt: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000),
          durationMinutes: 45,
          status: "SCHEDULED",
        },
      }),
      prisma.interview.create({
        data: {
          applicationId: applications[8].id,
          interviewerId: users[0].id,
          type: "TECHNICAL",
          scheduledAt: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
          durationMinutes: 120,
          status: "SCHEDULED",
        },
      }),
      prisma.interview.create({
        data: {
          applicationId: applications[10].id,
          interviewerId: users[1].id,
          type: "PHONE_SCREEN",
          scheduledAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), // 1 day ago
          durationMinutes: 30,
          status: "COMPLETED",
          rating: 4,
          notes: "Strong candidate, good communication skills.",
        },
      }),
    ]);

    // Create communities
    const communities = await Promise.all([
      prisma.community.create({
        data: {
          name: "Frontend Developers",
          description: "Talented frontend developers in our pipeline",
          color: "#3B82F6",
          companyId: company.id,
          createdById: users[0].id,
        },
      }),
      prisma.community.create({
        data: {
          name: "Senior Engineers",
          description: "Experienced engineers for senior roles",
          color: "#10B981",
          companyId: company.id,
          createdById: users[0].id,
        },
      }),
      prisma.community.create({
        data: {
          name: "Designers",
          description: "Product and UI/UX designers",
          color: "#EC4899",
          companyId: company.id,
          createdById: users[1].id,
        },
      }),
      prisma.community.create({
        data: {
          name: "DevOps & SRE",
          description: "Infrastructure and reliability engineers",
          color: "#F59E0B",
          companyId: company.id,
          createdById: users[2].id,
        },
      }),
    ]);

    // Add members to communities
    await Promise.all([
      prisma.communityMember.create({ data: { communityId: communities[0].id, candidateId: candidates[0].id, addedById: users[0].id } }),
      prisma.communityMember.create({ data: { communityId: communities[0].id, candidateId: candidates[3].id, addedById: users[0].id } }),
      prisma.communityMember.create({ data: { communityId: communities[0].id, candidateId: candidates[7].id, addedById: users[0].id } }),
      prisma.communityMember.create({ data: { communityId: communities[1].id, candidateId: candidates[2].id, addedById: users[0].id } }),
      prisma.communityMember.create({ data: { communityId: communities[1].id, candidateId: candidates[4].id, addedById: users[0].id } }),
      prisma.communityMember.create({ data: { communityId: communities[1].id, candidateId: candidates[8].id, addedById: users[0].id } }),
      prisma.communityMember.create({ data: { communityId: communities[2].id, candidateId: candidates[1].id, addedById: users[1].id } }),
      prisma.communityMember.create({ data: { communityId: communities[2].id, candidateId: candidates[9].id, addedById: users[1].id } }),
      prisma.communityMember.create({ data: { communityId: communities[3].id, candidateId: candidates[5].id, addedById: users[2].id } }),
    ]);

    // Create tags
    const tags = await Promise.all([
      prisma.tag.create({ data: { name: "Top Performer", color: "#10B981", companyId: company.id } }),
      prisma.tag.create({ data: { name: "Referral", color: "#3B82F6", companyId: company.id } }),
      prisma.tag.create({ data: { name: "High Potential", color: "#8B5CF6", companyId: company.id } }),
      prisma.tag.create({ data: { name: "Quick Hire", color: "#F59E0B", companyId: company.id } }),
      prisma.tag.create({ data: { name: "Remote Ready", color: "#06B6D4", companyId: company.id } }),
    ]);

    // Add tags to candidates
    await Promise.all([
      prisma.candidateTag.create({ data: { candidateId: candidates[0].id, tagId: tags[0].id, addedById: users[0].id } }),
      prisma.candidateTag.create({ data: { candidateId: candidates[0].id, tagId: tags[2].id, addedById: users[0].id } }),
      prisma.candidateTag.create({ data: { candidateId: candidates[1].id, tagId: tags[1].id, addedById: users[1].id } }),
      prisma.candidateTag.create({ data: { candidateId: candidates[2].id, tagId: tags[0].id, addedById: users[0].id } }),
      prisma.candidateTag.create({ data: { candidateId: candidates[4].id, tagId: tags[1].id, addedById: users[1].id } }),
      prisma.candidateTag.create({ data: { candidateId: candidates[5].id, tagId: tags[4].id, addedById: users[2].id } }),
      prisma.candidateTag.create({ data: { candidateId: candidates[8].id, tagId: tags[2].id, addedById: users[0].id } }),
    ]);

    // Create notes
    await Promise.all([
      prisma.note.create({
        data: {
          applicationId: applications[0].id,
          userId: users[0].id,
          content: "Strong technical skills demonstrated in the initial screening. Excellent experience with React and TypeScript.",
          isPrivate: false,
        },
      }),
      prisma.note.create({
        data: {
          applicationId: applications[0].id,
          userId: users[1].id,
          content: "Very professional communication. Asked great questions about the team structure.",
          isPrivate: false,
        },
      }),
      prisma.note.create({
        data: {
          applicationId: applications[3].id,
          userId: users[1].id,
          content: "Portfolio is impressive. Design thinking is exactly what we need.",
          isPrivate: false,
        },
      }),
      prisma.note.create({
        data: {
          applicationId: applications[5].id,
          userId: users[0].id,
          content: "Passed all technical interviews with flying colors. Ready to extend offer.",
          isPrivate: true,
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      message: "Database seeded successfully",
      data: {
        companies: 1,
        users: users.length,
        jobs: jobs.length,
        candidates: candidates.length,
        applications: applications.length,
        interviews: 5,
        communities: communities.length,
        tags: tags.length,
      },
    });
  } catch (error) {
    console.error("Error seeding database:", error);
    return NextResponse.json(
      { success: false, error: "Failed to seed database", details: String(error) },
      { status: 500 }
    );
  }
}

// GET /api/seed - Check seed status
export async function GET() {
  try {
    const [
      companiesCount,
      usersCount,
      jobsCount,
      candidatesCount,
      applicationsCount,
      interviewsCount,
      communitiesCount,
    ] = await Promise.all([
      prisma.company.count(),
      prisma.user.count(),
      prisma.job.count(),
      prisma.candidate.count(),
      prisma.application.count(),
      prisma.interview.count(),
      prisma.community.count(),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        companies: companiesCount,
        users: usersCount,
        jobs: jobsCount,
        candidates: candidatesCount,
        applications: applicationsCount,
        interviews: interviewsCount,
        communities: communitiesCount,
      },
    });
  } catch (error) {
    console.error("Error checking seed status:", error);
    return NextResponse.json(
      { success: false, error: "Failed to check seed status" },
      { status: 500 }
    );
  }
}
