const paths = {
  dashboard: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  content: "M4 3h12l4 4v14H4z M8 11h8 M8 15h8 M8 7h4",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 3a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  community: "M21 11a8 8 0 0 1-8 8H7l-5 3 2-6a8 8 0 1 1 17-5z M8 9h8 M8 13h5",
  contact: "M3 5h18v14H3z M3 6l9 7 9-7",
  security: "M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6z M12 8v5 M12 16h.01",
  project: "M3 7h7l2-3h9v16H3z M7 12h10 M7 16h6",
  growth: "M3 20h18 M6 16l5-5 4 3 6-9 M17 5h4v4",
} as const;
export type AdminIconName = keyof typeof paths;
export default function AdminIcon({ name }: { name: AdminIconName }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
