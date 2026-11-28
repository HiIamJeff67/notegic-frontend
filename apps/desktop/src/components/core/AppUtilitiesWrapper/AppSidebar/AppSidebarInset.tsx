import { SidebarInset } from "@packages/components/shadcn/sidebar";
import type { ReactNode } from "react";

const AppSidebarInset = ({ children }: { children: ReactNode }) => {
  return (
    <SidebarInset
      className="h-full min-h-0 min-w-0 overflow-hidden"
      style={{
        paddingTop:
          "var(--desktop-content-top-inset, var(--desktop-titlebar-height))",
      }}
    >
      {children}
    </SidebarInset>
  );
};

export default AppSidebarInset;
