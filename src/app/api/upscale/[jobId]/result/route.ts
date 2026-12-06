import { NextResponse } from "next/server";
import { getJob } from "@/lib/server/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Streams the provider output for a finished job. Only URLs the server itself
 * stored on the job are followed (no client-supplied upstream).
 */
export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await context.params;
  const job = getJob(jobId);
  if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });

  const upstream = job.providerState?.upstream;
  if (!upstream) return NextResponse.json({ error: "Job has no result yet." }, { status: 409 });

  try {
    if (upstream.startsWith("data:image/")) {
      const [header, encoded] = upstream.split(",", 2);
      const mime = header.slice(5, header.indexOf(";")) || "image/png";
      const bytes = Buffer.from(encoded, "base64");
      return new NextResponse(new Uint8Array(bytes), {
        headers: { "content-type": mime, "cache-control": "private, max-age=300" },
      });
    }

    const response = await fetch(upstream, { cache: "no-store" });
    if (!response.ok || !response.body) {
      return NextResponse.json({ error: "Upstream result unavailable." }, { status: 502 });
    }
    return new NextResponse(response.body, {
      headers: {
        "content-type": response.headers.get("content-type") ?? "image/png",
        "cache-control": "private, max-age=300",
      },
    });
  } catch (error) {
    console.error("[api/upscale/result]", error);
    return NextResponse.json({ error: "Could not fetch the result image." }, { status: 502 });
  }
}
