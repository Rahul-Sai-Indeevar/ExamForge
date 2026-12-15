export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({
    status: "ok",
    service: "examforge-web",
    phase: "0",
    time: new Date().toISOString(),
  });
}
