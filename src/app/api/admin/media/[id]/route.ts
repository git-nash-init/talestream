import { deleteMedia, getMedia, renameMedia, writeMediaAudit } from "@/lib/db/media";
import { StorageError } from "@/lib/storage";
import { adminRoute, json, readJson } from "../../upload/_lib/http";

type Ctx = { params: Promise<{ id: string }> };

async function idFrom(ctx: Ctx): Promise<number> {
  const { id } = await ctx.params;
  if (!/^\d{1,15}$/.test(id)) throw new StorageError("Invalid media id", 400, "bad_id");
  return Number(id);
}

/** GET -> MediaDTO (with usedBy) */
export async function GET(req: Request, ctx: Ctx) {
  return adminRoute(req, { mutate: false }, async () => {
    const m = await getMedia(await idFrom(ctx));
    if (!m) throw new StorageError("Media not found", 404, "not_found");
    return json(m);
  });
}

/** PATCH {name} -> renamed MediaDTO */
export async function PATCH(req: Request, ctx: Ctx) {
  return adminRoute(req, { mutate: true }, async (admin) => {
    const id = await idFrom(ctx);
    const { name } = await readJson<{ name?: unknown }>(req);
    if (typeof name !== "string") throw new StorageError("Enter a new name", 400, "bad_name");
    const before = await getMedia(id);
    if (!before) throw new StorageError("Media not found", 404, "not_found");
    const after = await renameMedia(id, name);
    if (after.relPath !== before.relPath) {
      await writeMediaAudit(admin.id, "media.rename", `media:${id}`, { from: before.relPath, to: after.relPath });
    }
    return json(after);
  });
}

/** DELETE -> {ok:true}; detaches the file from episodes/covers and removes it from disk. */
export async function DELETE(req: Request, ctx: Ctx) {
  return adminRoute(req, { mutate: true }, async (admin) => {
    const id = await idFrom(ctx);
    const before = await getMedia(id);
    if (!before) throw new StorageError("Media not found", 404, "not_found");
    await deleteMedia(id);
    await writeMediaAudit(admin.id, "media.delete", `media:${id}`, {
      relPath: before.relPath,
      name: before.originalName,
      usedBy: before.usedBy ?? [],
    });
    return json({ ok: true });
  });
}
