import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { FleetProvider } from "@/lib/store";
import { AppShell } from "@/components/app-shell";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

const sans = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Monitoring Armada",
  description: "Monitoring kendaraan dan pengingat servis rutin",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className={sans.variable + " font-sans"}>
        <TooltipProvider>
          <FleetProvider>
            <AppShell>{children}</AppShell>
          </FleetProvider>
          <Toaster theme="light" richColors position="top-right" />
        </TooltipProvider>
      </body>
    </html>
  );
}
