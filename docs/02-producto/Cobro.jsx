import { useState, useEffect } from "react";
import { Banknote, CreditCard, Smartphone, Divide, Check, Delete, MessageCircle } from "lucide-react";

const c = {
  bg: "#141210", surface: "#1C1916", s2: "#221E18", s3: "#2A251F",
  ink: "#F2EDE3", muted: "#A89D8C", faint: "#968C7A",
  amber: "#D89A4B", amberB: "#E8B36A", amberD: "#A56A2A", tint: "rgba(216,154,75,.10)",
  line: "#2B2520", lineS: "#3A332A", green: "#6FB07A",
};
const fh = "'Space Grotesk', system-ui, sans-serif";
const fm = "'IBM Plex Mono', ui-monospace, monospace";
const fb = "'Inter', system-ui, sans-serif";
const grain =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

const EASE = "cubic-bezier(.23,1,.32,1)";
const css = `
.ek *{box-sizing:border-box;margin:0;padding:0}
.ek button{font-family:inherit}
.ek .m{transition:background .18s ${EASE},border-color .18s ${EASE},transform .18s ${EASE}}
.ek .m:hover{background:${c.s3};transform:translateY(-1px)}
.ek .key{transition:background .14s ${EASE},transform .12s ${EASE}}
.ek .key:hover{background:${c.s3}}
.ek .key:active{background:${c.lineS};transform:scale(.96)}
.ek .hero{transition:background .18s ${EASE},transform .18s ${EASE},color .18s ${EASE}}
.ek .hero:hover{background:${c.amber};color:#211710}
.ek .hero:hover .hicon{stroke:#211710}
.ek .hero:active{transform:scale(.985)}
.ek .gbtn{transition:border-color .18s ${EASE},color .18s ${EASE}}
.ek .gbtn:hover{border-color:${c.muted};color:${c.ink}}
@keyframes ekblink{50%{opacity:0}}
.ek .caret{display:inline-block;width:2px;height:24px;margin-left:4px;background:${c.amber};vertical-align:-3px;animation:ekblink 1s steps(1) infinite}
`;

const items = [
  { q: 2, n: "Birria de res", s: "orden", p: "240.00" },
  { q: 1, n: "Media orden mixta", s: "", p: "70.00" },
  { q: 3, n: "Consomé", s: "", p: "90.00" },
  { q: 2, n: "Refresco", s: "", p: "56.00" },
  { q: 1, n: "Quesabirria", s: "orden 4", p: "130.00" },
];
const methods = [
  { id: "efectivo", label: "Efectivo", Icon: Banknote },
  { id: "tarjeta", label: "Tarjeta", Icon: CreditCard },
  { id: "transfer", label: "Transfer.", Icon: Smartphone },
  { id: "combinado", label: "Combinado", Icon: Divide },
];
const keys = ["7", "8", "9", "4", "5", "6", "1", "2", "3", "0", ".", "c"];

export default function Cobro() {
  const TOTAL = 644.6;
  const [recibido, setRecibido] = useState("700");
  const [metodo, setMetodo] = useState("efectivo");
  const [clock, setClock] = useState("14:38");

  useEffect(() => {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap";
    document.head.appendChild(l);
    const tick = () => {
      const d = new Date();
      setClock(String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"));
    };
    tick();
    const id = setInterval(tick, 10000);
    return () => clearInterval(id);
  }, []);

  const fmt = (n) => "$" + n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const r = parseFloat(recibido || "0") || 0;
  const cambio = r - TOTAL;
  const press = (k) => {
    if (k === "c") setRecibido((s) => s.slice(0, -1));
    else if (k === ".") setRecibido((s) => (s.includes(".") ? s : s + "."));
    else setRecibido((s) => s + k);
  };

  const chip = { display: "flex", alignItems: "center", gap: 7, fontFamily: fm, fontSize: 11, color: c.muted, border: `1px solid ${c.lineS}`, borderRadius: 7, padding: "6px 11px" };

  return (
    <div className="ek" style={{ minHeight: "100vh", background: c.bg, fontFamily: fb, color: c.ink, display: "flex", alignItems: "center", justifyContent: "center", padding: 30, position: "relative" }}>
      <style>{css}</style>
      <div style={{ position: "fixed", inset: 0, pointerEvents: "none", opacity: 0.045, backgroundImage: grain }} />
      <div style={{ width: "100%", maxWidth: 980, position: "relative", zIndex: 1 }}>
        <div style={{ background: c.surface, border: `1px solid ${c.lineS}`, borderRadius: 14, overflow: "hidden", boxShadow: "0 30px 60px -34px rgba(0,0,0,.7)" }}>

          {/* App bar */}
          <div style={{ display: "flex", alignItems: "center", gap: 16, height: 60, padding: "0 20px", background: c.s2, borderBottom: `1px solid ${c.line}` }}>
            <div style={{ fontFamily: fh, fontWeight: 700, fontSize: 17, letterSpacing: "-.01em" }}>ensoulve<span style={{ color: c.amber }}>.</span> brasa</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, paddingLeft: 16, borderLeft: `1px solid ${c.lineS}` }}>
              <span style={{ fontFamily: fh, fontWeight: 600, fontSize: 15 }}>Cobrar</span>
              <span style={{ fontFamily: fm, fontSize: 11, color: c.faint, letterSpacing: ".04em" }}>Mesa 3 · Folio A-1042</span>
            </div>
            <div style={{ flex: 1 }} />
            <div style={chip}><span style={{ width: 7, height: 7, borderRadius: "50%", background: c.green }} />En línea</div>
            <div style={chip}>Caja 1 · Beto</div>
            <div style={{ fontFamily: fm, fontSize: 12, color: c.faint }}>{clock}</div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.05fr" }}>
            {/* Cuenta */}
            <div style={{ background: c.s2, borderRight: `1px solid ${c.line}`, display: "flex", flexDirection: "column", minHeight: 520 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 20px 12px" }}>
                <span style={{ fontFamily: fm, fontSize: 11, letterSpacing: ".16em", color: c.faint }}>CUENTA</span>
                <span style={{ fontFamily: fm, fontSize: 11, color: c.muted, border: `1px solid ${c.lineS}`, borderRadius: 6, padding: "4px 10px" }}>Mesa 3 · 2 pers</span>
              </div>
              <div style={{ flex: 1, padding: "0 12px" }}>
                {items.map((it, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 8px", borderBottom: `1px solid ${c.line}` }}>
                    <span style={{ fontFamily: fm, fontSize: 12, color: c.amber, minWidth: 24 }}>{it.q}</span>
                    <span style={{ flex: 1, fontSize: 14 }}>{it.n}{it.s && <small style={{ display: "block", color: c.faint, fontSize: 11, marginTop: 2 }}>{it.s}</small>}</span>
                    <span style={{ fontFamily: fm, fontSize: 13 }}>{it.p}</span>
                  </div>
                ))}
              </div>
              <div style={{ padding: "18px 20px", borderTop: `1px solid ${c.lineS}`, background: c.s3 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: c.muted, padding: "4px 0" }}><span>Subtotal</span><span>586.00</span></div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: c.muted, padding: "4px 0" }}><span>Propina sugerida (10%)</span><span>58.60</span></div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 12, paddingTop: 14, borderTop: `1px solid ${c.lineS}` }}>
                  <span style={{ fontFamily: fm, fontSize: 11, letterSpacing: ".12em", color: c.faint }}>TOTAL</span>
                  <b style={{ fontFamily: fh, fontWeight: 700, fontSize: 32, letterSpacing: "-.01em" }}>{fmt(TOTAL)}</b>
                </div>
              </div>
            </div>

            {/* Pago */}
            <div style={{ padding: "22px 20px", display: "flex", flexDirection: "column", gap: 18 }}>
              <div style={{ fontFamily: fm, fontSize: 11, letterSpacing: ".16em", color: c.faint }}>FORMA DE PAGO</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10 }}>
                {methods.map(({ id, label, Icon }) => {
                  const sel = metodo === id;
                  return (
                    <button key={id} className="m" onClick={() => setMetodo(id)} style={{ height: 64, border: `1px solid ${sel ? c.amber : c.lineS}`, borderRadius: 10, background: sel ? c.tint : c.s2, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, cursor: "pointer" }}>
                      <Icon size={20} strokeWidth={1.8} color={sel ? c.amberB : c.muted} />
                      <span style={{ fontFamily: fm, fontSize: 10, letterSpacing: ".04em", color: sel ? c.amberB : c.muted, textTransform: "uppercase" }}>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1.15fr 1fr", gap: 16, alignItems: "start" }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 9 }}>
                  {keys.map((k) => (
                    <button key={k} className="key" onClick={() => press(k)} style={{ height: 58, border: `1px solid ${c.lineS}`, borderRadius: 10, background: c.s2, color: k === "c" ? c.muted : c.ink, fontFamily: k === "c" ? fm : fh, fontWeight: 600, fontSize: k === "c" ? 13 : 20, letterSpacing: k === "c" ? ".06em" : 0, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      {k === "c" ? <Delete size={18} strokeWidth={1.8} /> : k}
                    </button>
                  ))}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ background: c.s2, border: `1px solid ${c.lineS}`, borderLeft: `2px solid ${c.amber}`, borderRadius: 10, padding: "14px 16px" }}>
                    <div style={{ fontFamily: fm, fontSize: 10, letterSpacing: ".1em", color: c.faint, textTransform: "uppercase" }}>Recibido</div>
                    <div style={{ fontFamily: fh, fontWeight: 700, fontSize: 26, marginTop: 5, textAlign: "right" }}>{fmt(r)}<span className="caret" /></div>
                  </div>
                  <div style={{ background: c.s2, border: `1px solid ${c.lineS}`, borderRadius: 10, padding: "14px 16px" }}>
                    <div style={{ fontFamily: fm, fontSize: 10, letterSpacing: ".1em", color: c.faint, textTransform: "uppercase" }}>Cambio</div>
                    <div style={{ fontFamily: fh, fontWeight: 700, fontSize: 26, marginTop: 5, textAlign: "right", color: cambio >= 0 ? c.green : c.faint }}>{cambio >= 0 ? fmt(cambio) : "—"}</div>
                  </div>
                </div>
              </div>

              <button className="hero" style={{ border: `1.5px solid ${c.amber}`, borderRadius: 12, padding: 18, cursor: "pointer", fontFamily: fh, fontWeight: 600, fontSize: 18, color: c.amberB, background: "transparent", display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
                <Check size={20} strokeWidth={2.2} />
                Cobrar {fmt(TOTAL)}
              </button>
              <button className="gbtn" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, fontFamily: fm, fontSize: 11, letterSpacing: ".06em", color: c.muted, background: "transparent", border: `1px solid ${c.lineS}`, borderRadius: 10, padding: "11px", cursor: "pointer", textTransform: "uppercase" }}>
                <MessageCircle size={14} strokeWidth={2} /> Enviar ticket por WhatsApp
              </button>
              <div style={{ fontFamily: fm, fontSize: 10, color: c.faint, textAlign: "center" }}>Descuentos y cancelaciones requieren autorización (PIN / Face ID)</div>
            </div>
          </div>
        </div>
        <div style={{ marginTop: 14, fontFamily: fm, fontSize: 11, color: c.faint, textAlign: "center", lineHeight: 1.7 }}>
          React + Lucide · tomado del ADN del sitio real de ENSOULVE (botón de contorno ámbar que se rellena, cursor de terminal, easing propio, grano) · teclea y el cambio se calcula en vivo.
        </div>
      </div>
    </div>
  );
}
