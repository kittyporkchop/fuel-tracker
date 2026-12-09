import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import AuthGate from "@/components/AuthGate";
import ClientOnly from "@/components/ClientOnly";
import TabBar from "@/components/TabBar";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Fuel",
  description: "Snap your food, see your macros.",
  appleWebApp: { capable: true, title: "Fuel", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0f0d14",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} h-full antialiased`}>
      <body className="min-h-full">
        <ClientOnly>
          <AuthGate>
          <div className="mx-auto w-full max-w-xl px-4 pb-28 pt-[max(1rem,env(safe-area-inset-top))]">
            {children}
          </div>
          <TabBar />
        </AuthGate>
        </ClientOnly>
      </body>
    </html>
  );
}
