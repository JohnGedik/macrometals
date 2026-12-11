import { ImageResponse } from "next/og";

export const alt = "Macro Metals Monitor — independent macro research";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "76px 84px",
        background: "#17342d",
        color: "#fffdf5",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
        <div
          style={{
            width: 72,
            height: 72,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            border: "2px solid #d7bd64",
            borderRadius: "50%",
            color: "#d7bd64",
            fontSize: 36,
          }}
        >
          M
        </div>
        <div style={{ fontSize: 31, letterSpacing: 3 }}>MACRO METALS MONITOR</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
        <div style={{ fontFamily: "serif", fontSize: 76, lineHeight: 1.02, maxWidth: 950 }}>
          Read the signal behind the market.
        </div>
        <div style={{ color: "#d7bd64", fontSize: 25, letterSpacing: 1.5 }}>
          GOLD · SILVER · COPPER · OIL
        </div>
      </div>
    </div>,
    size,
  );
}
