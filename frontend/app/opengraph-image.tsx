import { ImageResponse } from "next/og";

export const alt = "TravolGo Recover: why 42 of 132 real booking dialogues never booked";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px", background: "#08080a", backgroundImage: "radial-gradient(800px 420px at 85% 0%, rgba(52,211,153,.28), transparent 70%), radial-gradient(600px 400px at 0% 100%, rgba(56,189,248,.12), transparent 70%)", color: "#ededef", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ width: 60, height: 60, borderRadius: 16, background: "linear-gradient(135deg,#6ee7b7,#10b981)", display: "flex", alignItems: "center", justifyContent: "center", }}><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#052e1f" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" /></svg></div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 30, fontWeight: 700 }}>TravolGo</div>
            <div style={{ fontSize: 22, color: "#34d399", fontWeight: 600 }}>Recover</div>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", padding: "8px 18px", borderRadius: 999, border: "1px solid rgba(52,211,153,.4)", background: "rgba(52,211,153,.12)", color: "#6ee7b7", fontSize: 22, fontWeight: 600 }}>Claude + rules · real data</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 64, fontWeight: 800, lineHeight: 1.08, letterSpacing: -2, display: "flex" }}>Why 42 of 132 real dialogues</div>
          <div style={{ fontSize: 64, fontWeight: 800, lineHeight: 1.08, letterSpacing: -2, display: "flex" }}>
            <span>never&nbsp;</span><span style={{ color: "#34d399" }}>booked</span>
          </div>
          <div style={{ marginTop: 22, fontSize: 25, color: "#a1a1aa", display: "flex" }}>MultiWOZ 2.2 hotel dialogues: a Claude + rules autopsy, booking-state accuracy, a win-back agent.</div>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 76, fontWeight: 800, color: "#34d399", letterSpacing: -2, display: "flex" }}>8,190 AED</div>
            <div style={{ fontSize: 24, color: "#a1a1aa", display: "flex" }}>recoverable, of 21,855 AED at stake in 42 not-booked dialogues</div>
          </div>
          <div style={{ fontSize: 20, color: "#5c5c66", display: "flex" }}>assumed rates, prototype</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
