import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "SOLIHA COOKING — Uchqo'rg'on";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Branded social preview card (Telegram, Instagram, Google…): round logo + slogans. */
export default async function OgImage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const ru = locale === "ru";
  const root = process.cwd();
  const font = (f: string) => readFile(join(root, "node_modules/@fontsource/merriweather/files", f));
  const [logo, l900, c900, l700, c700] = await Promise.all([
    readFile(join(root, "public/brand/logo.png"), "base64"),
    font("merriweather-latin-900-normal.woff"),
    font("merriweather-cyrillic-900-normal.woff"),
    font("merriweather-latin-700-normal.woff"),
    font("merriweather-cyrillic-700-normal.woff"),
  ]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: "#F4F3F0", padding: 40, fontFamily: ru ? "MerriweatherCyr, Merriweather" : "Merriweather, MerriweatherCyr" }}>
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: "#ffffff", borderRadius: 48, padding: "0 72px", gap: 64 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/png;base64,${logo}`} width={380} height={380} alt="" style={{ borderRadius: 999, boxShadow: "0 18px 40px -16px rgba(185,156,92,0.8)" }} />
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ display: "flex", fontSize: 22, letterSpacing: 4, color: "#8f763f", fontWeight: 700 }}>{ru ? "УЧКУРГАН · С 2020 ГОДА" : "UCHQO'RG'ON · 2020-YILDAN"}</div>
            <div style={{ display: "flex", fontSize: 92, fontWeight: 900, color: "#1a1a1a", marginTop: 16, lineHeight: 1 }}>{ru ? "МИР" : "TORTLAR"}</div>
            <div style={{ display: "flex", fontSize: 92, fontWeight: 900, color: "#DCC38B", lineHeight: 1.1 }}>{ru ? "ТОРТОВ!" : "OLAMI!"}</div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 10, marginTop: 28 }}>
              {(ru ? ["Халяль и чистота!", "Качество — прежде всего!"] : ["Halol va pokiza!", "Sifat, birinchi o'rinda!"]).map((t) => (
                <div key={t} style={{ display: "flex", fontSize: 22, fontWeight: 700, color: "#1a1a1a", background: "#F3EBDD", borderRadius: 999, padding: "8px 22px" }}>{t}</div>
              ))}
            </div>
            <div style={{ display: "flex", fontSize: 26, fontWeight: 700, color: "#57524c", marginTop: 24 }}>solihacooking.uz</div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Merriweather", data: l900, weight: 900, style: "normal" },
        { name: "MerriweatherCyr", data: c900, weight: 900, style: "normal" },
        { name: "Merriweather", data: l700, weight: 700, style: "normal" },
        { name: "MerriweatherCyr", data: c700, weight: 700, style: "normal" },
      ],
    },
  );
}
