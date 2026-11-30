import { ImageResponse } from "next/og";

export const alt = "Tetnaz Grafix: design, print and branding in Nairobi";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "radial-gradient(circle at 85% 10%, #2c4a12 0%, #0b0d0a 60%)",
          color: "#f3f5ef",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", gap: 10 }}>
          {["#00aeef", "#ec008c", "#fff200", "#82bf41"].map((c) => (
            <div key={c} style={{ width: 22, height: 22, borderRadius: 11, background: c }} />
          ))}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 40, color: "#82bf41", letterSpacing: 6, fontWeight: 700 }}>TETNAZ GRAFIX</div>
          <div style={{ fontSize: 88, fontWeight: 800, lineHeight: 1.05, marginTop: 16 }}>We breathe life into print.</div>
        </div>
        <div style={{ fontSize: 30, color: "#a3aa9a" }}>Signage · Large format · Apparel · Gifts · Business print · Nairobi</div>
      </div>
    ),
    size,
  );
}
