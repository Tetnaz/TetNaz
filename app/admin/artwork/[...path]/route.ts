import { currentAdmin } from "@/lib/admin/auth";
import { downloadPrivate } from "@/lib/pgrest";

// Downloads a customer's artwork file for any signed-in staff member. Always sent
// as a download (never shown inline) so an uploaded file can't run in the browser.
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const admin = await currentAdmin();
  if (!admin || admin.mustChangePassword) return new Response("Not allowed", { status: 403 });
  const path = (await params).path.map(decodeURIComponent).join("/");
  if (!/^artwork\/[\w./-]+$/.test(path) || path.includes("..")) return new Response("Not found", { status: 404 });
  const res = await downloadPrivate(path);
  if (!res.ok) return new Response("Not found", { status: 404 });
  return new Response(res.body, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${path.split("/").pop()}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
