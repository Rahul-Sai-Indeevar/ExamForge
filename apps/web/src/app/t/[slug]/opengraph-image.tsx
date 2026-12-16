import { ImageResponse } from "next/og";
import { getSharedTestMetadata } from "@/lib/discovery/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const alt = "ExamForge public test";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const test = await getSharedTestMetadata(slug).catch(() => null);

  const title = test?.title ?? "ExamForge mock tests";
  const meta = [test?.examType, test?.subject, test?.difficulty].filter(Boolean).join("  /  ");
  const author = test ? `${test.ownerName} @${test.ownerUsername}` : "ExamForge";

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        height: "100%",
        width: "100%",
        flexDirection: "column",
        justifyContent: "space-between",
        backgroundColor: "#080b12",
        padding: 64,
        color: "#f8fafc",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 52,
            height: 52,
            borderRadius: 14,
            background: "rgba(52,211,153,0.16)",
            border: "1px solid rgba(52,211,153,0.36)",
            color: "#6ee7b7",
            fontSize: 26,
            fontWeight: 700,
          }}
        >
          EF
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: -0.5 }}>ExamForge</div>
          <div style={{ fontSize: 17, color: "#94a3b8" }}>
            Timed mock tests from question papers
          </div>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
        <div
          style={{
            display: "flex",
            alignSelf: "flex-start",
            borderRadius: 999,
            border: "1px solid rgba(52,211,153,0.35)",
            background: "rgba(52,211,153,0.12)",
            color: "#a7f3d0",
            padding: "8px 16px",
            fontSize: 20,
          }}
        >
          Public test
        </div>
        <div
          style={{
            display: "flex",
            fontSize: title.length > 70 ? 54 : 66,
            fontWeight: 750,
            lineHeight: 1.08,
            letterSpacing: -1.4,
            maxWidth: 1040,
          }}
        >
          {title}
        </div>
        {meta ? (
          <div style={{ display: "flex", fontSize: 24, color: "#cbd5e1" }}>{meta}</div>
        ) : null}
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderTop: "1px solid rgba(255,255,255,0.12)",
          paddingTop: 24,
          fontSize: 20,
          color: "#94a3b8",
        }}
      >
        <div style={{ display: "flex" }}>by {author}</div>
        <div style={{ display: "flex", color: "#6ee7b7" }}>Search, attempt, compare</div>
      </div>
    </div>,
    size,
  );
}
