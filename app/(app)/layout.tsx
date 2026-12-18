import { Sidebar } from "@/components/Sidebar";
import { MobileNavProvider } from "@/components/MobileNav";
import { RecapSources } from "@/components/RecapSources";
import { DhammaCliPanel } from "@/components/dhamma-video/DhammaCliPanel";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <MobileNavProvider>
      <div className="flex h-screen p-2 md:p-3.5">
        <Sidebar />
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[14px] bg-panel md:border md:border-line">
          <DhammaCliPanel>
            {children}
            <RecapSources />
          </DhammaCliPanel>
        </div>
      </div>
    </MobileNavProvider>
  );
}
