"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ComponentProps } from "react";

// Tema claro/oscuro POR DISPOSITIVO (localStorage), default claro, sin "seguir
// al sistema" (decisión 28-jun, Sistema_de_Diseno §8). next-themes evita el
// FOUC con un script inline; el <html> lleva suppressHydrationWarning.
export function ThemeProvider({
  children,
  ...props
}: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      disableTransitionOnChange
      storageKey="ensoulve-brasa-theme"
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}
