"use client";

import { useEffect } from "react";
import { reportarError } from "@/components/reporte-errores";

export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  // Un error que tumba la app entera es justo el que hay que ver en el log.
  useEffect(() => {
    reportarError("pantalla", error);
  }, [error]);

  return (
    <html lang="es">
      <body>
        <div style={{ padding: "2rem", fontFamily: "sans-serif" }}>
          <h2>Algo salió muy mal.</h2>
          <button
            onClick={() => unstable_retry()}
            style={{
              padding: "0.5rem 1rem",
              background: "#1a1a1a",
              color: "#fff",
              border: "none",
              borderRadius: "4px",
              cursor: "pointer",
            }}
          >
            Reintentar
          </button>
        </div>
      </body>
    </html>
  );
}
