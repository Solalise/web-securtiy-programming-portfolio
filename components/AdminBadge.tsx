export default function AdminBadge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "success" | "warning" | "danger" | "info" }) {
  return <span className={`admin-badge admin-badge-${tone}`}>{children}</span>;
}
