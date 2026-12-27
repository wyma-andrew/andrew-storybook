import { requireAdminPage } from "@/lib/api/feature-page";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdminPage();
  return children;
}
