// Microsoft Teams brand colours, from the official mark
const TEAMS_LIGHT = "#7B83EB";
const TEAMS_MID = "#5059C9";
const TEAMS_DARK = "#4B53BC";
const TEAMS_LETTER = "#FFFFFF";

interface TeamsLogoProps {
  className?: string;
}

/** The Microsoft Teams logo, for places where a Teams meeting is made or joined. */
export function TeamsLogo({ className = "h-5 w-5" }: TeamsLogoProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      <circle cx="19" cy="5.5" r="2.6" fill={TEAMS_LIGHT} />
      <path d="M15 9.5h7a1 1 0 0 1 1 1v5.2a3.6 3.6 0 0 1-3.6 3.6h-.2A3.6 3.6 0 0 1 15 16z" fill={TEAMS_LIGHT} />
      <circle cx="12.5" cy="4.6" r="3.3" fill={TEAMS_MID} />
      <path d="M8 9h9a1 1 0 0 1 1 1v6.4a5.6 5.6 0 0 1-10 3.4z" fill={TEAMS_MID} />
      <rect x="1" y="6.5" width="12" height="12" rx="1.6" fill={TEAMS_DARK} />
      <path d="M4.2 9.6h5.6v1.5H7.8v5.3H6.2v-5.3H4.2z" fill={TEAMS_LETTER} />
    </svg>
  );
}
