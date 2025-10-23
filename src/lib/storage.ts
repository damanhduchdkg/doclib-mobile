import { supabase } from "./supabase";

/**
 * Upload file từ thiết bị lên bucket 'docs' theo chuẩn:
 * storage_path = <folderId>/<originalName>
 */
export async function uploadFromDevice(
  folderId: string,
  localUri: string,
  originalName: string,
  contentType?: string
) {
  // RN/Expo: fetch(localUri) để lấy blob
  const r = await fetch(localUri);
  const blob = await r.blob();

  const storagePath = `${folderId}/${originalName}`;
  const { error } = await supabase.storage
    .from("docs")
    .upload(storagePath, blob, { contentType, upsert: true });
  if (error) throw error;
  return storagePath;
}

/** Đổi đường dẫn (rename/move) object trong bucket 'docs' */
export async function moveStorageObject(oldPath: string, newPath: string) {
  const { data, error } = await supabase.storage
    .from("docs")
    .move(oldPath, newPath);
  if (error) throw error;
  return data;
}

/** Xoá object trong bucket 'docs' */
export async function removeStorageObject(path: string) {
  const { error } = await supabase.storage.from("docs").remove([path]);
  if (error) throw error;
}
