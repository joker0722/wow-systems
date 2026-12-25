import type { Metadata, Viewport } from "next";
import { PwaRegister } from "@/components/PwaRegister";
import { AppSplashScreen } from "@/components/AppSplashScreen";
import { APPS_ENABLED } from "@/lib/constants";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#06070A" },
    { media: "(prefers-color-scheme: light)", color: "#F1F3F7" },
  ],
};

export const metadata: Metadata = {
  title: "WOW Systems | Prospecção & Vendas",
  applicationName: "WOW Systems",
  description:
    "CRM de prospecção ativa, gestão de vendas, faturamento com comprovantes e gerador de esboços para agências web.",
  ...(APPS_ENABLED
    ? {
        manifest: "/manifest.webmanifest",
        appleWebApp: {
          capable: true,
          title: "WOW Systems",
          statusBarStyle: "black-translucent",
        },
      }
    : {}),
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [{ url: "/icon.png", type: "image/png" }],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

const themeInitScript = `(function(){try{var t=localStorage.getItem("wow_theme");var isDark=t?t==="dark":true;document.documentElement.classList.toggle("dark",isDark);var b=localStorage.getItem("crm_brand");var isVendra=b==="VENDRA";document.documentElement.dataset.brand=isVendra?"vendra":"wow";if(isVendra){document.title="Vendra | Prospec\\u00e7\\u00e3o & Vendas";}if(sessionStorage.getItem("wow_splash_seen")==="1"){document.documentElement.classList.add("wow-splash-skip");}}catch(e){document.documentElement.classList.add("dark");document.documentElement.dataset.brand="wow";}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap"
        />
      </head>
      <body className="bg-canvas text-ink antialiased selection:bg-crimson/25 selection:text-ink">
        {APPS_ENABLED && <AppSplashScreen />}
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
