import { ImageResponse } from "next/og";

// The link preview chat apps show for PlayRoom links. Rendered once at build time.
export const alt = "PlayRoom: free multiplayer games with friends, live on camera";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          gap: 64,
          padding: 80,
          background: "linear-gradient(135deg, #171717 0%, #262626 60%, #78350f 100%)",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <svg width="260" height="260" viewBox="0 0 64 64">
          <path
            fill="#f59e0b"
            d="M14 18h12a6 6 0 1 1 12 0h12v12a6 6 0 1 0 0 12v12H38a6 6 0 1 1-12 0H14V42a6 6 0 1 0 0-12z"
          />
        </svg>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 96, fontWeight: 700, letterSpacing: -2 }}>PlayRoom</div>
          <div style={{ fontSize: 40, color: "#d4d4d4", maxWidth: 700 }}>
            Free multiplayer games with friends. Share a code, play live on camera.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
