import { getAdmin, getViewer } from "@/lib/auth/session";
import { json } from "@/lib/auth/request";

/**
 * GET /api/me -> { viewer: ViewerDTO | null }
 * A signed-in admin who has no viewer (Google) session is shown as a subscriber, so admins can
 * watch every series for free. id 0 means "not a real user row": likes/progress routes ignore it
 * because they read the viewer session directly.
 */
export async function GET() {
  const viewer = await getViewer();
  if (viewer) return json({ viewer }, 200, { Vary: "Cookie" });
  const admin = await getAdmin();
  if (admin) {
    return json(
      { viewer: { id: 0, name: "Admin", email: admin.email, avatarUrl: null, isSubscriber: true, premiumUntil: null } },
      200,
      { Vary: "Cookie" },
    );
  }
  return json({ viewer: null }, 200, { Vary: "Cookie" });
}
