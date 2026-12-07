import { NextResponse } from "next/server";
import { uploadCharLimit } from "@/lib/limits";
import { getJob } from "@/lib/server/jobs";
import { isImageContentType, safeResultUrl } from "@/lib/server/url-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESULT_HEADERS = {
  "cache-control": "private, max-age=300",
  "x-content-type-options": "nosniff",
};

/**
 * Streams the provider output for a finished job. Only URLs the server itself
 * stored on the job are followed (no client-supplied upstream), and only over
 * http(s) or as a base64 image data URL.
 */
export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await context.params;
  const job = getJob(jobId);
  if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });

  const upstream = safeResultUrl(job.providerState?.upstream);
  if (!upstream) return NextResponse.json({ error: "Job has no result yet." }, { status: 409 });

  try {
    if (upstream.startsWith("data:image/")) {
      const comma = upstream.indexOf(",");
      const header = upstream.slice(0, comma);
      const encoded = upstream.slice(comma + 1);
      if (encoded.length > uploadCharLimit()) {
        return NextResponse.json({ error: "Result image is too large to stream." }, { status: 502 });
      }
      const mime = header.slice(5, header.indexOf(";")).toLowerCase();
      if (!isImageContentType(mime)) {
        return NextResponse.json({ error: "Result is not an image." }, { status: 502 });
      }
      const bytes = Buffer.from(encoded, "base64");
      return new NextResponse(new Uint8Array(bytes), {
        headers: { ...RESULT_HEADERS, "content-type": mime },
      });
    }

    const response = await fetch(upstream, { cache: "no-store", redirect: "follow" });
    if (!response.ok || !response.body) {
      return NextResponse.json({ error: "Upstream result unavailable." }, { status: 502 });
    }
    // Providers may redirect to a CDN; re-check where the request landed.
    if (!safeResultUrl(response.url)) {
      await response.body.cancel().catch(() => undefined);
      return NextResponse.json({ error: "Upstream redirected to an unsupported URL." }, { status: 502 });
    }

    // Never relay an upstream content type verbatim: this response is
    // navigable, so a non-image type would be rendered by the browser.
    const upstreamType = response.headers.get("content-type");
    if (!isImageContentType(upstreamType)) {
      await response.body.cancel().catch(() => undefined);
      return NextResponse.json({ error: "Upstream result is not an image." }, { status: 502 });
    }

    return new NextResponse(response.body, {
      headers: { ...RESULT_HEADERS, "content-type": upstreamType as string },
    });
  } catch (error) {
    console.error("[api/upscale/result]", error);
    return NextResponse.json({ error: "Could not fetch the result image." }, { status: 502 });
  }
}
