import { notFound } from "next/navigation";

/** Developer sandboxes (/dev/*) exist in `pnpm dev` only; production builds answer 404. */
export default function DevLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return children;
}
