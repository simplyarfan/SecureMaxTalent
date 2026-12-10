/**
 * A template remounts on every page change (a layout does not), so its
 * wrapper replays the page-enter motion from globals.css each time you move
 * between sections of the dashboard.
 */
export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  return <div className="motion-page">{children}</div>;
}
