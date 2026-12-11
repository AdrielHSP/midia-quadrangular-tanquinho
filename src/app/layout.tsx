import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/Auth";
import { Shell } from "@/components/Shell";
import { Atualizador } from "@/components/Atualizador";

export const metadata: Metadata = {
  title: "Mídia Quadrangular Tanquinho",
  description: "App da equipe de mídia da Quadrangular Tanquinho",
  applicationName: "Mídia QT",
  appleWebApp: { capable: true, title: "Mídia QT", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b3c51",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <Atualizador />
        <AuthProvider>
          <Shell>{children}</Shell>
        </AuthProvider>
      </body>
    </html>
  );
}
