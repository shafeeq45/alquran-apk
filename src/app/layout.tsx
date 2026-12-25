import type { Metadata, Viewport } from "next";
import { Amiri, El_Messiri, Plus_Jakarta_Sans, Scheherazade_New } from "next/font/google";
import PrayerAlarmProvider from "@/components/PrayerAlarmProvider";
import ServiceWorkerRegistrar from "@/components/ServiceWorkerRegistrar";
import WelcomeIntro from "@/components/WelcomeIntro";
import "./globals.css";

const messiri = El_Messiri({
  subsets: ["latin", "arabic"],
  weight: ["600", "700"],
  variable: "--font-messiri",
  display: "swap",
  fallback: ["Georgia", "serif"],
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const amiri = Amiri({
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  variable: "--font-amiri",
  display: "swap",
});

const scheherazade = Scheherazade_New({
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  variable: "--font-scheherazade",
  display: "swap",
});

export const metadata: Metadata = {
  title: "BilalQur'an",
  description: "Al-Qur'an Digital, Jadwal Sholat & Pengingat Harian.",
  manifest: "/manifest.json",
  applicationName: "BilalQur'an",
  appleWebApp: {
    capable: true,
    title: "BilalQur'an",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/icons/logo.svg", type: "image/svg+xml" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf8f5" },
    { media: "(prefers-color-scheme: dark)", color: "#0f172a" },
  ],
};

const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('alquran_theme');
    if (stored === 'sepia') {
      document.documentElement.classList.add('sepia');
    } else if (stored !== 'light') {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${jakarta.variable} ${amiri.variable} ${scheherazade.variable} ${messiri.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col selection:bg-teal-600/20 selection:text-teal-900 dark:selection:bg-teal-400/20 dark:selection:text-teal-100">
        <WelcomeIntro />
        <ServiceWorkerRegistrar />
        <PrayerAlarmProvider />
        {children}
      </body>
    </html>
  );
}
