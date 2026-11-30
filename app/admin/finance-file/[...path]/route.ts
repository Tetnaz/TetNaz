import { currentAdmin } from "@/lib/admin/auth";
import { downloadPrivate } from "@/lib/pgrest";

// Opens a receipt / supplier invoice from private storage, for finance users only.
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const admin = await currentAdmin();
  if (!admin || !admin.finance || admin.mustChangePassword) return new Response("Not allowed", { status: 403 });
  const path = (await params).path.map(decodeURIComponent).join("/");
  if (!/^receipts\/[\w./-]+$/.test(path) || path.includes("..")) return new Response("Not found", { status: 404 });
  const res = await downloadPrivate(path);
  if (!res.ok) return new Response("Not found", { status: 404 });
  return new Response(res.body, {
    headers: {
      "Content-Type": res.headers.get("content-type") ?? "application/octet-stream",
      "Content-Disposition": `inline; filename="${path.split("/").pop()}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
