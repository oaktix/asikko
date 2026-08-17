export default function Template({ children }: { children: React.ReactNode }) {
  // Re-mounts per navigation -> replays a subtle fade-up for an app-like screen transition.
  return <div className="animate-fade-up">{children}</div>;
}
