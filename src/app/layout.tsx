import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = { title: { default: "AI Website Factory", template: "%s | AI Website Factory" }, description: "Crea, publica y gestiona webs de contenido desde un único panel.", robots: { index: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
          <Toaster position="bottom-right" theme="system" toastOptions={{ className: "!bg-popover !text-foreground !border-border !font-sans" }} />
        </ThemeProvider>
      </body>
    </html>
  );
}
