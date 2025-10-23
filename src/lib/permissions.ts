// src/lib/permissions.ts
import { supabase } from "./supabase";

export type Access = "read" | "write" | "owner";

export async function listFolderAccess(folderId: string) {
  return supabase
    .from("permissions")
    .select(
      // lấy mọi cột profiles qua FK permissions_user_id_fkey
      "id, user_id, folder_id, access, created_at, profiles:profiles!permissions_user_id_fkey(*)"
    )
    .eq("folder_id", folderId)
    .order("created_at", { ascending: true });
}

// Nếu bạn vẫn muốn thêm bằng email: thử tìm trong profiles.email,
// còn nếu bảng không có cột email thì trả lỗi để app xử lý fallback.
export async function findUserIdByEmail(email: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, email") // nếu profiles không có cột email sẽ lỗi
    .ilike("email", email)
    .limit(1)
    .maybeSingle();

  if (error) return { userId: null, error };
  return { userId: data?.id ?? null, error: null };
}

export async function grantFolderAccess(opts: {
  user_id: string;
  folder_id: string;
  access?: Access;
}) {
  const { user_id, folder_id, access = "read" } = opts;
  return supabase.from("permissions").insert({ user_id, folder_id, access });
}

export async function updateFolderAccess(permissionId: string, access: Access) {
  return supabase.from("permissions").update({ access }).eq("id", permissionId);
}

export async function revokeFolderAccess(permissionId: string) {
  return supabase.from("permissions").delete().eq("id", permissionId);
}
