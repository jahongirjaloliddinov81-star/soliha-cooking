import { ImageResponse } from "next/og";

export const alt = "SOLIHA COOKING — Uchqo'rg'on";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Branded social preview card (used when links are shared in Telegram, Instagram, etc.). */
export default async function OgImage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const line = locale === "ru" ? "Торты и десерты ручной работы · Учкурган" : "Qo'lda tayyorlangan tortlar va shirinliklar · Uchqo'rg'on";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #2b1a14 0%, #4a2a20 55%, #8f2c48 100%)", color: "#faf6f0" }}>
        <div style={{ fontSize: 30, letterSpacing: 12, color: "#d9b26a" }}>EST. UCHQO&apos;RG&apos;ON</div>
        <div style={{ fontSize: 120, fontWeight: 700, letterSpacing: 6, marginTop: 20 }}>SOLIHA</div>
        <div style={{ fontSize: 48, letterSpacing: 24, color: "#d9b26a", marginTop: -6 }}>COOKING</div>
        <div style={{ width: 160, height: 2, background: "#d9b26a", margin: "36px 0" }} />
        <div style={{ fontSize: 34 }}>{line}</div>
      </div>
    ),
    size,
  );
}
