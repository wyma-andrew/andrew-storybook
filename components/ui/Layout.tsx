import { MobileNavButton } from "@/components/MobileNav";

export function Body({ children }: { children: React.ReactNode }) {
  return <div className="flex-1 overflow-auto py-5 md:py-9">{children}</div>;
}

export function Wrap({
  wide = false,
  children,
  className = "",
}: {
  wide?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`mx-auto px-4 md:px-6 ${wide ? "max-w-[1180px]" : "max-w-[820px]"} ${className}`}>{children}</div>;
}

export function TopBar({ children }: { children: React.ReactNode }) {
  return (
    // The hamburger lives here rather than in each page: TopBar is the one
    // header every `(app)` page (except the chapter pages, which have their own)
    // already renders, so mobile nav comes for free with it.
    <header className="flex items-center gap-3.5 border-b border-line px-4 py-3 md:px-6 md:py-4">
      <MobileNavButton className="-ml-1" />
      {children}
    </header>
  );
}

export function Crumb({ children, className = "text-[13px]" }: { children: React.ReactNode; className?: string }) {
  return <div className={`flex min-w-0 items-center gap-2 text-fg-3 [&>a]:text-fg-2 [&>a]:no-underline hover:[&>a]:text-fg ${className}`}>{children}</div>;
}
