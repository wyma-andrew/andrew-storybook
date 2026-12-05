import { requireFeaturePage } from "@/lib/api/feature-page";

export default async function RecapV3Layout({ children }: { children: React.ReactNode }) {
  await requireFeaturePage("movie_recap");
  return children;
}
