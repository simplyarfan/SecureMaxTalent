// Display helpers for job listings, shared by the careers pages.

const EMPLOYMENT_TYPES: Record<string, string> = {
  FULL_TIME: "Full-time",
  PART_TIME: "Part-time",
  CONTRACT: "Contract",
  INTERNSHIP: "Internship",
  REMOTE: "Remote",
};

export function formatEmploymentType(type: string): string {
  return EMPLOYMENT_TYPES[type] || type;
}

export function formatSalary(min?: number | null, max?: number | null, currency?: string | null): string | null {
  if (!min && !max) return null;
  const formatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency || "SAR",
    maximumFractionDigits: 0,
  });
  if (min && max) return `${formatter.format(min)} – ${formatter.format(max)}`;
  if (min) return `From ${formatter.format(min)}`;
  return `Up to ${formatter.format(max as number)}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function formatPostedAgo(date: string): string {
  const diffDays = Math.floor((Date.now() - new Date(date).getTime()) / DAY_MS);
  if (diffDays <= 0) return "Posted today";
  if (diffDays === 1) return "Posted yesterday";
  if (diffDays < 7) return `Posted ${diffDays} days ago`;
  if (diffDays < 30) {
    const weeks = Math.floor(diffDays / 7);
    return `Posted ${weeks} ${weeks === 1 ? "week" : "weeks"} ago`;
  }
  const months = Math.floor(diffDays / 30);
  return `Posted ${months} ${months === 1 ? "month" : "months"} ago`;
}

export type DescriptionBlock =
  | { kind: "heading"; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; items: string[] };

const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/;

/**
 * Job descriptions are typed as plain text by recruiters. Turn the common
 * shapes into structure: "- item" lines become a list, and a short line that
 * introduces a list ("What you will do") becomes a small heading. Everything
 * else stays a paragraph. Output is text only; React escapes it.
 */
export function parseJobDescription(text: string): DescriptionBlock[] {
  const blocks: DescriptionBlock[] = [];
  const chunks = text.replace(/\r\n/g, "\n").split(/\n\s*\n/);

  for (const chunk of chunks) {
    const lines = chunk.split("\n").map((l) => l.trim()).filter(Boolean);
    let paragraph: string[] = [];
    let list: string[] = [];

    const flushParagraph = () => {
      if (paragraph.length) blocks.push({ kind: "paragraph", text: paragraph.join(" ") });
      paragraph = [];
    };
    const flushList = () => {
      if (list.length) blocks.push({ kind: "list", items: list });
      list = [];
    };

    lines.forEach((line, index) => {
      if (BULLET.test(line)) {
        flushParagraph();
        list.push(line.replace(BULLET, ""));
        return;
      }
      flushList();
      const next = lines[index + 1];
      const introducesList = next !== undefined && BULLET.test(next) && line.length <= 60;
      if (introducesList) {
        flushParagraph();
        blocks.push({ kind: "heading", text: line.replace(/:$/, "") });
      } else {
        paragraph.push(line);
      }
    });
    flushParagraph();
    flushList();
  }
  return blocks;
}
