// The official Microsoft Teams mark (CC0 copy from gilbarbara/logos), served from /public
const TEAMS_LOGO_SRC = "/brand/microsoft-teams.svg";

interface TeamsLogoProps {
  className?: string;
}

/** The Microsoft Teams logo, for places where a Teams meeting is made or joined. */
export function TeamsLogo({ className = "h-5 w-5" }: TeamsLogoProps) {
  // eslint-disable-next-line @next/next/no-img-element -- a tiny static SVG, no optimisation needed
  return <img src={TEAMS_LOGO_SRC} alt="" aria-hidden="true" className={`${className} object-contain`} draggable={false} />;
}
