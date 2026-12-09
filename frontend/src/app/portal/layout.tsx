import { PortalShell } from "@/components/portal-shell";
import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Your workspace",
  robots: { index: false, follow: false },
};
export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PortalShell>{children}</PortalShell>;
}
