import { requireAdminPage } from "@/lib/api/feature-page";

export default async function ToolsLayout({ children }: { children: React.ReactNode }) {
  await requireAdminPage();
  return children;
}
