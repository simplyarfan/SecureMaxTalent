import { ImageResponse } from "next/og";
import prisma from "@/lib/db";

export const runtime = "nodejs";

export const alt = "Job at SecureMax";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

const EMPLOYMENT_TYPE_LABEL: Record<string, string> = {
  FULL_TIME: "Full-time",
  PART_TIME: "Part-time",
  CONTRACT: "Contract",
  INTERNSHIP: "Internship",
  TEMPORARY: "Temporary",
};

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let title = "Job Opportunity";
  let companyName = "SecureMax";
  let location = "Remote";
  let employmentType = "Full-time";
  let department = "";

  try {
    const job = await prisma.job.findUnique({
      where: { id },
      select: {
        title: true,
        location: true,
        employmentType: true,
        department: true,
        company: {
          select: { name: true },
        },
      },
    });

    if (job) {
      title = job.title;
      companyName = job.company.name;
      location = job.location || "Remote";
      employmentType = EMPLOYMENT_TYPE_LABEL[job.employmentType] || "Full-time";
      department = job.department || "";
    }
  } catch {
    // Use defaults
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)",
          fontFamily: "system-ui, sans-serif",
          padding: "60px",
        }}
      >
        {/* Top: Logo + Company */}
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <svg
            width="48"
            height="48"
            viewBox="0 0 492 501"
            fill="#ea1c24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <g transform="translate(0,501) scale(0.1,-0.1)" stroke="none">
              <path d="M2965 4580 c-110 -8 -246 -36 -350 -72 -16 -5 -43 -13 -60 -18 -274 -75 -670 -292 -953 -522 l-72 -59 -21 3 -20 3 -16 30 c-9 17 -20 37 -24 45 -5 8 -16 31 -25 51 -8 20 -26 56 -39 80 l-23 44 -18 0 -19 0 -11 -55 c-7 -30 -20 -86 -29 -125 -9 -38 -22 -95 -29 -125 -23 -96 -106 -407 -152 -565 -14 -49 -30 -103 -34 -120 -4 -16 -12 -41 -17 -55 -6 -14 -13 -42 -17 -62 l-7 -38 20 0 c16 0 49 19 141 81 45 30 301 190 438 274 9 6 35 22 57 36 22 14 47 29 55 32 8 4 29 16 45 27 17 11 37 23 45 27 8 3 33 18 55 32 44 28 52 33 140 81 71 38 86 50 80 60 -8 12 -101 40 -136 40 -49 0 -179 33 -179 45 0 6 20 24 44 39 24 15 53 35 63 44 22 19 49 38 78 52 11 6 34 19 50 30 48 31 284 147 355 174 203 77 356 112 563 127 l148 11 137 -11 c230 -18 372 -55 559 -147 50 -25 100 -44 110 -42 l18 4 -2 19 c-3 36 -34 109 -79 187 l-45 76 -73 70 -74 70 -95 46 c-53 25 -104 46 -115 46 -11 0 -38 7 -61 15 l-42 14 -142 4 c-78 1 -178 0 -222 -3z" />
              <path d="M1185 4521 c-22 -4 -67 -20 -99 -37 l-60 -29 -59 -60 c-72 -73 -142 -175 -229 -335 -39 -72 -115 -276 -143 -385 -111 -429 -49 -889 181 -1359 19 -38 38 -74 43 -80 4 -6 11 -22 14 -35 l6 -25 -11 -13 c-6 -7 -27 -13 -47 -13 -20 0 -61 -7 -91 -15 -30 -8 -73 -15 -95 -15 -22 0 -46 -4 -53 -8 l-13 -9 7 -16 c3 -9 45 -40 92 -68 98 -58 184 -114 417 -268 88 -58 164 -108 169 -110 10 -4 220 -151 241 -168 18 -14 63 -32 68 -26 8 7 -3 69 -25 148 -24 81 -69 257 -104 400 -13 55 -28 114 -33 130 -5 17 -19 75 -31 130 -11 55 -27 125 -35 155 -7 30 -21 98 -31 150 -9 52 -23 101 -30 109 l-13 14 -15 -12 c-8 -7 -18 -23 -22 -34 -7 -22 -77 -177 -93 -207 -4 -8 -17 -16 -27 -18 l-19 -3 -13 22 c-30 47 -93 311 -112 464 -6 44 -15 104 -20 134 -28 156 23 568 91 736 4 11 12 36 18 55 29 102 102 257 169 358 23 35 42 67 42 70 0 4 12 21 28 38 15 17 45 52 66 78 21 26 59 67 82 91 47 46 53 59 28 69 -20 8 -187 6 -239 -3z" />
              <path d="M3425 3959 c-116 -11 -536 -32 -785 -38 l-215 -6 0 -15 c0 -12 61 -65 291 -253 90 -74 231 -198 446 -389 115 -104 216 -188 225 -188 l16 0 -7 50 c-4 28 -16 79 -27 115 -11 35 -20 81 -22 102 l-2 37 39 19 40 19 136 -139 c126 -128 261 -273 285 -305 6 -7 26 -33 46 -58 98 -122 197 -286 285 -470 112 -236 157 -593 110 -874 l-17 -98 12 -14 11 -13 27 13 c115 60 238 238 264 384 l12 63 -7 152 -6 152 -21 115 c-31 167 -46 216 -119 395 -25 61 -56 124 -68 140 -13 17 -27 41 -33 55 -48 113 -429 530 -484 530 -4 0 -28 15 -52 33 -56 42 -154 103 -230 143 -33 17 -73 39 -90 48 -16 9 -38 16 -47 16 -10 0 -22 10 -29 22 l-11 21 80 78 c98 96 132 136 132 155 l0 14 -52 -1 c-29 -1 -89 -5 -133 -10z" />
            </g>
          </svg>
          <div style={{ fontSize: 28, fontWeight: 600, color: "#94a3b8" }}>
            {companyName}
          </div>
        </div>

        {/* Middle: Job Title */}
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div
            style={{
              fontSize: 52,
              fontWeight: 700,
              color: "white",
              letterSpacing: "-0.02em",
              lineHeight: 1.2,
              maxWidth: "900px",
            }}
          >
            {title.length > 60 ? title.slice(0, 57) + "..." : title}
          </div>
          <div style={{ display: "flex", gap: "24px", marginTop: "8px" }}>
            {[location, employmentType, ...(department ? [department] : [])].map((tag) => (
              <div
                key={tag}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  color: "#cbd5e1",
                  fontSize: 20,
                }}
              >
                <div
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    background: "#ea1c24",
                  }}
                />
                {tag}
              </div>
            ))}
          </div>
        </div>

        {/* Bottom: CTA */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ fontSize: 20, color: "#64748b" }}>SecureMax Careers</div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              background: "#ea1c24",
              color: "white",
              padding: "12px 28px",
              borderRadius: "8px",
              fontSize: 20,
              fontWeight: 600,
            }}
          >
            Apply Now
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
