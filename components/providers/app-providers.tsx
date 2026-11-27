"use client";

import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { PwaRegister } from "@/components/pwa-register";
import { DatabaseProvider } from "@/components/providers/database-provider";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <DatabaseProvider>
        <PwaRegister />
        {children}
      </DatabaseProvider>
    </ThemeProvider>
  );
}
