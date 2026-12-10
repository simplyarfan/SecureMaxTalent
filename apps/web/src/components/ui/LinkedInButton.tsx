import { clsx } from "clsx";

interface LinkedInButtonProps {
  /** The candidate's LinkedIn address; when empty the button is shown disabled */
  url?: string | null;
  className?: string;
}

const NO_PROFILE_HINT = "No LinkedIn account found";

/** LinkedIn's "in" mark, drawn in white for the blue button */
function LinkedInMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="currentColor" aria-hidden="true">
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
    </svg>
  );
}

function toAbsoluteUrl(url: string): string {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

/** Opens the candidate's LinkedIn profile. Without one it stays visible but disabled,
 *  and hovering or focusing it explains why. */
export function LinkedInButton({ url, className }: LinkedInButtonProps) {
  const trimmed = url?.trim();

  if (trimmed) {
    return (
      <a
        href={toAbsoluteUrl(trimmed)}
        target="_blank"
        rel="noopener noreferrer"
        className={clsx("btn btn-linkedin", className)}
      >
        <LinkedInMark /> LinkedIn
      </a>
    );
  }

  return (
    <span className={clsx("group relative inline-flex", className)}>
      <button
        type="button"
        aria-disabled="true"
        aria-describedby="linkedin-missing-hint"
        onClick={(e) => e.preventDefault()}
        className="btn btn-linkedin cursor-not-allowed opacity-45 hover:bg-linkedin/95 active:scale-100"
      >
        <LinkedInMark /> LinkedIn
      </button>
      <span
        id="linkedin-missing-hint"
        role="tooltip"
        className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-[12.5px] font-medium text-white opacity-0 shadow-card transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100"
      >
        {NO_PROFILE_HINT}
      </span>
    </span>
  );
}
