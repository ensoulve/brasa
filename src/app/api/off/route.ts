// Proxy servidor para Open Food Facts — evita CORS y añade User-Agent correcto.
// GET /api/off?barcode=7501055300114
// Responde { found: false } si el producto no existe; nunca lanza 5xx al cliente.
// Cache 24 h en el edge (producto rara vez cambia de nombre/marca).
import { NextRequest, NextResponse } from "next/server";
import { esCodigoBarras } from "@/lib/barcode";

const UA = "ENSOULVE-Brasa/0.2 (POS piloto Comercio; contacto hola@ensoulve.com)";
const FIELDS = "code,product_name,product_name_es,brands,quantity";

export async function GET(req: NextRequest) {
  const barcode = req.nextUrl.searchParams.get("barcode");
  if (!barcode || !esCodigoBarras(barcode)) {
    return NextResponse.json({ error: "Código de barras inválido" }, { status: 400 });
  }

  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=${FIELDS}`,
      {
        headers: { "User-Agent": UA },
        next: { revalidate: 86400 },
      } as RequestInit,
    );

    if (!res.ok) return NextResponse.json({ found: false });

    const data = (await res.json()) as {
      status: number;
      product?: {
        product_name?: string;
        product_name_es?: string;
        brands?: string;
        quantity?: string;
      };
    };

    if (data.status === 0 || !data.product) {
      return NextResponse.json({ found: false });
    }

    const p = data.product;
    const nombre = (p.product_name_es ?? p.product_name ?? "").trim();
    const marca = (p.brands ?? "").split(",")[0].trim();
    const presentacion = (p.quantity ?? "").trim();

    return NextResponse.json({ found: true, nombre, marca, presentacion });
  } catch {
    // Red caída u OFF no disponible → degradación graceful.
    return NextResponse.json({ found: false });
  }
}
