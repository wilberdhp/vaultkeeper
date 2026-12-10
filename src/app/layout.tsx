import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { LocaleProvider } from "@/i18n/provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "VaultKeeper",
  description:
    "Gestor personal de contraseñas y secretos digitales con cifrado Zero-Knowledge en el cliente.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={GeistSans.className}>
      <body className="min-h-screen antialiased">
        <LocaleProvider>{children}</LocaleProvider>
      </body>
    </html>
  );
}
