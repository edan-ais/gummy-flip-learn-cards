import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type MyProfile = { name: string; avatar: string | null };

export async function fetchMyProfile(): Promise<MyProfile> {
  const { data: auth } = await supabase.auth.getUser();
  const u = auth.user;
  if (!u) return { name: "", avatar: null };
  const { data } = await supabase.from("profiles").select("display_name,settings").eq("id", u.id).maybeSingle();
  const avatar = (data?.settings as Record<string, unknown> | null)?.avatar;
  const name = String(u.user_metadata?.name ?? data?.display_name ?? "").trim();
  return { name, avatar: typeof avatar === "string" && avatar.startsWith("data:image/") ? avatar : null };
}

/** Name and photo for the signed-in user. The photo is a small picture stored with the profile. */
export function useMyProfile() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["my-profile"],
    staleTime: 10 * 60_000,
    queryFn: fetchMyProfile,
  });
  return { profile: q.data, refresh: () => qc.invalidateQueries({ queryKey: ["my-profile"] }) };
}

/** Save a new name and/or photo. Pass avatar as null to leave it alone, or "" to remove it. */
export async function saveMyProfile(p: { name: string; avatar?: string | null }) {
  const { data: auth } = await supabase.auth.getUser();
  const u = auth.user;
  if (!u) throw new Error("Please sign in again.");
  const name = p.name.trim().slice(0, 40);
  if (!name) throw new Error("Please add a name.");
  const { error: e1 } = await supabase.auth.updateUser({ data: { name } });
  if (e1) throw e1;
  const { data } = await supabase.from("profiles").select("settings").eq("id", u.id).maybeSingle();
  const settings = { ...((data?.settings as Record<string, unknown> | null) ?? {}) };
  if (p.avatar === "") delete settings.avatar;
  else if (p.avatar) settings.avatar = p.avatar;
  const { error: e2 } = await supabase.from("profiles").upsert({ id: u.id, display_name: name, settings: settings as never });
  if (e2) throw e2;
}

/** Square 256px JPEG data URL from a photo the person picked. */
export async function photoToAvatar(f: File): Promise<string> {
  const bmp = await createImageBitmap(f, { imageOrientation: "from-image" } as ImageBitmapOptions);
  const side = Math.min(bmp.width, bmp.height), size = 256;
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  cv.getContext("2d")!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  bmp.close?.();
  return cv.toDataURL("image/jpeg", 0.82);
}
