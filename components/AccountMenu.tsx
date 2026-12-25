"use client";

import { useRouter } from "next/navigation";
import { Menu, MenuTrigger, MenuItem } from "@geckoui/geckoui";
import { Button } from "@/components/ui/Button";
import { useRead, useWrite } from "@/lib/spoosh";

export function AccountMenu({ collapsed = false }: { collapsed?: boolean }) {
  const { data: me } = useRead((api) => api("auth/me").GET());
  const { trigger: signOut } = useWrite((api) => api("auth/sign-out").POST());
  const router = useRouter();

  if (!me) return null;

  async function handleSignOut() {
    await signOut();
    router.push("/sign-in");
    router.refresh();
  }

  return (
    // Docked in the sidebar footer near the bottom of the screen — open
    // upward, or a bottom-heavy viewport clips the panel.
    <Menu className={collapsed ? "" : "!block w-full"} menuClassName="min-w-[220px] p-0" placement="top-start">
      <MenuTrigger>
        {({ toggleMenu, open }) => (
          <Button
            variant="ghost"
            aria-label={`Account: ${me.email}`}
            aria-haspopup="menu"
            aria-expanded={open}
            title={me.email}
            onClick={toggleMenu}
            className={`!flex !h-auto items-center !gap-2 !rounded-[9px] !text-fg-2 hover:!bg-hover hover:!text-fg ${
              collapsed ? "!p-1" : "w-full !justify-start !p-1.5"
            }`}
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-full border border-line-2 bg-hover text-[11px] font-semibold">
              {me.email.slice(0, 2).toUpperCase()}
            </span>
            {!collapsed && <span className="min-w-0 flex-1 truncate text-left text-[12.5px] font-normal">{me.email}</span>}
          </Button>
        )}
      </MenuTrigger>

      <div className="break-all border-b border-line px-3.5 py-3 text-[12.5px] text-fg-2">{me.email}</div>
      <MenuItem onClick={() => router.push("/account")}>Account</MenuItem>
      <MenuItem onClick={handleSignOut}>
        <span className="text-danger">Sign out</span>
      </MenuItem>
    </Menu>
  );
}
