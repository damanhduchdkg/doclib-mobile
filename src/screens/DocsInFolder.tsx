// src/screens/DocsInFolder.tsx
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  RefreshControl,
  Alert,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  InteractionManager,
  Pressable,
} from "react-native";
import { supabase } from "../lib/supabase";
import DocViewer from "../components/DocViewer";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { decode as atob } from "base-64";
import DateTimePicker from "@react-native-community/datetimepicker";

/* ============ Types ============ */
type Row = {
  id: string;
  title: string;
  updated_at: string;
  storage_path: string;
  mime_type: string | null;
};
type FolderRow = { id: string; name: string; updated_at: string };
type PermItem = {
  id: string;
  user_id: string;
  folder_id: string;
  access: "read" | "write" | "owner" | string;
  created_at: string;
  email: string | null;
};

/* ============ Helpers ============ */
const sanitize = (s: string) => s.replace(/[^\w\s.-]/g, "_");
const b64ToUint8 = (b64: string) =>
  Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const iconForFile = (mime?: string | null, title?: string) => {
  const n = (title ?? "").toLowerCase();
  const m = (mime ?? "").toLowerCase();
  if (m.startsWith("image/")) return "🖼️";
  if (m === "application/pdf" || n.endsWith(".pdf")) return "📕";
  if (m.includes("word") || n.endsWith(".doc") || n.endsWith(".docx"))
    return "📝";
  if (m.includes("excel") || n.endsWith(".xls") || n.endsWith(".xlsx"))
    return "📊";
  if (m.includes("powerpoint") || n.endsWith(".ppt") || n.endsWith(".pptx"))
    return "📈";
  if (m.startsWith("audio/")) return "🎵";
  if (m.startsWith("video/")) return "🎞️";
  if (n.endsWith(".zip") || n.endsWith(".rar") || n.endsWith(".7z"))
    return "🗜️";
  if (n.endsWith(".txt") || m === "text/plain") return "📄";
  return "📄";
};
const startOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const endOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
};
const waitForUIIdle = () =>
  new Promise<void>((r) =>
    InteractionManager.runAfterInteractions(() =>
      setTimeout(r, Platform.OS === "ios" ? 250 : 120)
    )
  );
const fmtDate = (d: Date | null) =>
  d
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`
    : "";

/* ============ Component ============ */
export default function DocsInFolder({
  folderId,
  folderName,
  isAdmin = false,
  onBack,
  onOpenFolder,
}: {
  folderId: string;
  folderName?: string;
  isAdmin?: boolean;
  onBack: () => void;
  onOpenFolder: (id: string, name?: string) => void;
}) {
  /* Filters */
  const [query, setQuery] = useState("");
  const [fromDate, setFromDate] = useState<Date | null>(null);
  const [toDate, setToDate] = useState<Date | null>(null);
  const [picker, setPicker] = useState<"none" | "from" | "to">("none");

  /* Lists */
  const [docs, setDocs] = useState<Row[]>([]);
  const [subs, setSubs] = useState<FolderRow[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [loadingSubs, setLoadingSubs] = useState(false);

  /* Viewer */
  const [viewer, setViewer] = useState({ open: false, title: "", url: "" });

  /* Menus / guards */
  const [menuOpen, setMenuOpen] = useState(false);
  const [isPicking, setIsPicking] = useState(false);

  /* Rename */
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [nameInput, setNameInput] = useState("");

  /* Permissions */
  const [permOpen, setPermOpen] = useState(false);
  const [perms, setPerms] = useState<PermItem[]>([]);
  const [permLoading, setPermLoading] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newAccess, setNewAccess] = useState<"read" | "write" | "owner">(
    "read"
  );

  /* ===== Loaders ===== */
  const loadDocs = useCallback(async () => {
    setLoadingDocs(true);
    let q = supabase
      .from("documents")
      .select("id,title,updated_at,storage_path,mime_type")
      .eq("folder_id", folderId)
      .order("updated_at", { ascending: false })
      .limit(300);

    if (query.trim()) q = q.ilike("title", `%${query.trim()}%`);
    if (fromDate) q = q.gte("updated_at", startOfDay(fromDate).toISOString());
    if (toDate) q = q.lt("updated_at", endOfDay(toDate).toISOString());

    const { data, error } = await q;
    if (error) Alert.alert("Lỗi tải tài liệu", error.message);
    setDocs((data as Row[]) ?? []);
    setLoadingDocs(false);
  }, [folderId, query, fromDate, toDate]);

  const loadSubs = useCallback(async () => {
    setLoadingSubs(true);
    let q = supabase
      .from("folders")
      .select("id,name,updated_at")
      .eq("parent_id", folderId)
      .order("updated_at", { ascending: false })
      .limit(200);

    if (query.trim()) q = q.ilike("name", `%${query.trim()}%`);
    if (fromDate) q = q.gte("updated_at", startOfDay(fromDate).toISOString());
    if (toDate) q = q.lt("updated_at", endOfDay(toDate).toISOString());

    const { data, error } = await q;
    if (error) Alert.alert("Lỗi tải thư mục con", error.message);
    setSubs((data as FolderRow[]) ?? []);
    setLoadingSubs(false);
  }, [folderId, query, fromDate, toDate]);

  const reloadAll = useCallback(
    () => Promise.all([loadDocs(), loadSubs()]),
    [loadDocs, loadSubs]
  );

  // debounce khi gõ
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      reloadAll();
    }, 250);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [query, fromDate, toDate, reloadAll]);

  // lần đầu/đổi folder
  useEffect(() => {
    reloadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folderId]);

  /* ===== Preview ===== */
  const signUrl = async (storagePath: string) => {
    const { data, error } = await supabase.storage
      .from("docs")
      .createSignedUrl(storagePath, 600);
    if (error || !data?.signedUrl) {
      Alert.alert("Không tạo được link", error?.message ?? "");
      return null;
    }
    return data.signedUrl;
  };
  const previewDoc = async (row: Row) => {
    const url = await signUrl(row.storage_path);
    if (!url) return;
    setViewer({ open: true, title: row.title, url });
  };

  /* ===== Quick ranges ===== */
  const quickToday = () => {
    const d = new Date();
    setFromDate(d);
    setToDate(d);
    reloadAll();
  };
  const quick7Days = () => {
    const t = new Date();
    const f = new Date();
    f.setDate(f.getDate() - 6);
    setFromDate(f);
    setToDate(t);
    reloadAll();
  };
  const quickThisMonth = () => {
    const n = new Date();
    const f = new Date(n.getFullYear(), n.getMonth(), 1);
    const t = new Date(n.getFullYear(), n.getMonth() + 1, 0);
    setFromDate(f);
    setToDate(t);
    reloadAll();
  };

  /* ===== Admin actions ===== */
  const closeMenuThen = async (fn: () => Promise<void> | void) => {
    setMenuOpen(false);
    Keyboard.dismiss();
    await waitForUIIdle();
    await fn();
  };

  const pickAndUpload = async () => {
    if (isPicking) return;
    setIsPicking(true);
    try {
      Keyboard.dismiss();
      await waitForUIIdle();

      const res = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
        type: "*/*",
      });
      if (res.canceled || !res.assets?.length) return;

      const file = res.assets[0];
      const safeName = sanitize(file.name ?? "file");
      const path = `${folderId}/${Date.now()}_${safeName}`;

      const base64 = await FileSystem.readAsStringAsync(file.uri, {
        encoding: "base64",
      });
      const bytes = b64ToUint8(base64);

      const { error: upErr } = await supabase.storage
        .from("docs")
        .upload(path, bytes, {
          contentType: file.mimeType ?? "application/octet-stream",
          upsert: false,
        });
      if (upErr) throw upErr;

      const { error: insErr } = await supabase.from("documents").insert({
        folder_id: folderId,
        title: safeName.replace(/\.[^.]+$/, ""),
        storage_path: path,
        mime_type: file.mimeType ?? null,
      });
      if (insErr) throw insErr;

      loadDocs();
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      if (msg.includes("Different document picking in progress")) {
        Alert.alert("Upload lỗi", "Đang mở hộp thoại chọn tệp khác, thử lại.");
      } else {
        Alert.alert("Upload lỗi", msg);
      }
    } finally {
      setIsPicking(false);
    }
  };

  const openRename = (row: Row) => {
    setEditing(row);
    setNameInput(row.title);
    setEditOpen(true);
  };
  const saveRename = async () => {
    if (!editing) return;
    const newTitle = nameInput.trim();
    if (!newTitle) return Alert.alert("Tên không hợp lệ");
    try {
      const ext = editing.storage_path.split(".").pop() ?? "bin";
      const newPath = `${folderId}/${Date.now()}_${sanitize(newTitle)}.${ext}`;
      const { error: mvErr } = await supabase.storage
        .from("docs")
        .move(editing.storage_path, newPath);
      if (mvErr) throw mvErr;
      const { error: upErr } = await supabase
        .from("documents")
        .update({ title: newTitle, storage_path: newPath })
        .eq("id", editing.id);
      if (upErr) throw upErr;

      setEditOpen(false);
      setEditing(null);
      loadDocs();
    } catch (e: any) {
      Alert.alert("Đổi tên lỗi", e?.message ?? String(e));
    }
  };
  const deleteDoc = async (row: Row) => {
    Alert.alert("Xoá tài liệu", `Xoá "${row.title}"?`, [
      { text: "Huỷ" },
      {
        text: "Xoá",
        style: "destructive",
        onPress: async () => {
          try {
            const { error: sErr } = await supabase.storage
              .from("docs")
              .remove([row.storage_path]);
            if (sErr) throw sErr;
            const { error: dErr } = await supabase
              .from("documents")
              .delete()
              .eq("id", row.id);
            if (dErr) throw dErr;
            loadDocs();
          } catch (e: any) {
            Alert.alert("Xoá lỗi", e?.message ?? String(e));
          }
        },
      },
    ]);
  };

  // subfolders CRUD
  const createSubfolder = async () => {
    const run = async (nameRaw?: string) => {
      const n = (nameRaw ?? "").trim();
      if (!n) return;
      try {
        const { error } = await supabase
          .from("folders")
          .insert({ name: n, parent_id: folderId });
        if (error) throw error;
        loadSubs();
      } catch (e: any) {
        Alert.alert("Tạo thư mục con lỗi", e?.message ?? String(e));
      }
    };
    // @ts-ignore
    if (Alert.prompt) {
      // @ts-ignore
      Alert.prompt(
        "Thư mục con",
        "Nhập tên thư mục con",
        [{ text: "Huỷ" }, { text: "Tạo", onPress: run }],
        "plain-text"
      );
    } else {
      // @ts-ignore
      const n = typeof prompt === "function" ? prompt("Tên thư mục con?") : "";
      await run(n ?? undefined);
    }
  };
  const renameSubfolder = async (f: FolderRow) => {
    const run = async (nameRaw?: string) => {
      const n = (nameRaw ?? "").trim();
      if (!n) return;
      try {
        const { error } = await supabase
          .from("folders")
          .update({ name: n })
          .eq("id", f.id);
        if (error) throw error;
        loadSubs();
      } catch (e: any) {
        Alert.alert("Đổi tên lỗi", e?.message ?? String(e));
      }
    };
    // @ts-ignore
    if (Alert.prompt) {
      // @ts-ignore
      Alert.prompt(
        "Đổi tên thư mục",
        "Tên mới",
        [{ text: "Huỷ" }, { text: "Lưu", onPress: run }],
        "plain-text",
        f.name
      );
    } else {
      // @ts-ignore
      const n =
        typeof prompt === "function" ? prompt("Tên mới?", f.name) : f.name;
      await run(n ?? undefined);
    }
  };
  const deleteSubfolder = async (f: FolderRow) => {
    try {
      const [{ count: docCount }, { count: subCount }] = await Promise.all([
        supabase
          .from("documents")
          .select("id", { count: "exact", head: true })
          .eq("folder_id", f.id),
        supabase
          .from("folders")
          .select("id", { count: "exact", head: true })
          .eq("parent_id", f.id),
      ]);
      if ((docCount ?? 0) > 0 || (subCount ?? 0) > 0) {
        return Alert.alert(
          "Không thể xoá",
          "Hãy xoá hết dữ liệu bên trong rồi thử lại."
        );
      }
    } catch {}
    Alert.alert("Xoá thư mục", `Xoá "${f.name}"?`, [
      { text: "Huỷ" },
      {
        text: "Xoá",
        style: "destructive",
        onPress: async () => {
          try {
            const { error } = await supabase
              .from("folders")
              .delete()
              .eq("id", f.id);
            if (error) throw error;
            loadSubs();
          } catch (e: any) {
            Alert.alert("Xoá thư mục lỗi", e?.message ?? String(e));
          }
        },
      },
    ]);
  };

  // permissions
  const loadPerms = async () => {
    if (!isAdmin) return;
    setPermLoading(true);
    try {
      const { data, error } = await supabase.rpc(
        "app_list_permissions_with_email",
        {
          p_folder: folderId,
        }
      );
      if (error) throw error;
      setPerms((data as PermItem[]) ?? []);
    } catch (e: any) {
      Alert.alert("Lỗi tải quyền", e?.message ?? String(e));
    } finally {
      setPermLoading(false);
    }
  };
  const openPerm = async () => {
    setPermOpen(true);
    await loadPerms();
  };
  const addMemberByEmail = async () => {
    const email = newEmail.trim();
    if (!email) return;
    try {
      const { error } = await supabase.rpc("app_grant_permission_by_email", {
        p_folder: folderId,
        p_email: email,
        p_access: newAccess,
      });
      if (error) throw error;
      setNewEmail("");
      await loadPerms();
    } catch (e: any) {
      const msg = e?.message ?? String(e);
      if (msg.includes("email_not_found")) {
        Alert.alert(
          "Không tìm thấy",
          "Không tồn tại người dùng với email này."
        );
      } else if (msg.includes("forbidden")) {
        Alert.alert("Không có quyền", "Chỉ admin mới cấp quyền bằng email.");
      } else {
        Alert.alert("Thêm quyền lỗi", msg);
      }
    }
  };
  const changeAccess = async (
    userId: string,
    level: "read" | "write" | "owner"
  ) => {
    try {
      const current = perms.find((p) => p.user_id === userId);
      if (!current?.email) {
        Alert.alert(
          "Không thể thay đổi",
          "Không tìm được email người dùng này."
        );
        return;
      }
      const { error } = await supabase.rpc("app_grant_permission_by_email", {
        p_folder: folderId,
        p_email: current.email,
        p_access: level,
      });
      if (error) throw error;
      await loadPerms();
    } catch (e: any) {
      Alert.alert("Đổi quyền lỗi", e?.message ?? String(e));
    }
  };
  const removePerm = async (userId: string) => {
    Alert.alert("Xoá quyền", "Bạn chắc chắn xoá quyền người này?", [
      { text: "Huỷ" },
      {
        text: "Xoá",
        style: "destructive",
        onPress: async () => {
          try {
            const { error } = await supabase
              .from("permissions")
              .delete()
              .eq("user_id", userId)
              .eq("folder_id", folderId);
            if (error) throw error;
            await loadPerms();
          } catch (e: any) {
            Alert.alert("Xoá quyền lỗi", e?.message ?? String(e));
          }
        },
      },
    ]);
  };

  /* ================= Render ================= */
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      {/* Header */}
      <View
        style={{
          paddingHorizontal: 16,
          paddingVertical: 8,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            flex: 1,
          }}
        >
          <TouchableOpacity
            onPress={onBack}
            style={{ paddingVertical: 6, paddingRight: 8 }}
          >
            <Text style={{ color: "#2563eb", fontSize: 18 }}>← Quay lại</Text>
          </TouchableOpacity>
          <Text style={{ fontSize: 20, fontWeight: "700" }} numberOfLines={1}>
            📁 {folderName ?? "Thư mục"}
          </Text>
        </View>

        {isAdmin && (
          <>
            <TouchableOpacity
              onPress={() => setMenuOpen(true)}
              accessibilityLabel="Mở menu"
              style={{
                paddingHorizontal: 12,
                paddingVertical: Platform.OS === "ios" ? 8 : 6,
                borderRadius: 10,
                backgroundColor: "#f3f4f6",
              }}
            >
              <Text
                style={{ fontSize: 18, fontWeight: "700", color: "#111827" }}
              >
                ⋯
              </Text>
            </TouchableOpacity>

            <Modal
              transparent
              visible={menuOpen}
              animationType="fade"
              onRequestClose={() => setMenuOpen(false)}
            >
              <TouchableOpacity
                activeOpacity={1}
                onPress={() => setMenuOpen(false)}
                style={{
                  flex: 1,
                  backgroundColor: "rgba(0,0,0,0.15)",
                  justifyContent: "flex-start",
                  alignItems: "flex-end",
                }}
              >
                <View
                  style={{
                    marginTop: 52,
                    marginRight: 12,
                    backgroundColor: "#fff",
                    borderRadius: 12,
                    paddingVertical: 6,
                    width: 220,
                    shadowColor: "#000",
                    shadowOpacity: 0.12,
                    shadowRadius: 8,
                    shadowOffset: { width: 0, height: 4 },
                    elevation: 6,
                  }}
                >
                  <TouchableOpacity
                    onPress={() => closeMenuThen(createSubfolder)}
                    style={{ paddingHorizontal: 14, paddingVertical: 12 }}
                  >
                    <Text style={{ color: "#111827", fontWeight: "700" }}>
                      + Thư mục con
                    </Text>
                  </TouchableOpacity>

                  <View style={{ height: 1, backgroundColor: "#f3f4f6" }} />

                  <TouchableOpacity
                    onPress={() => closeMenuThen(openPerm)}
                    style={{ paddingHorizontal: 14, paddingVertical: 12 }}
                  >
                    <Text style={{ color: "#4f46e5", fontWeight: "700" }}>
                      Quyền (thư mục này)
                    </Text>
                  </TouchableOpacity>

                  <View style={{ height: 1, backgroundColor: "#f3f4f6" }} />

                  <TouchableOpacity
                    onPress={() => closeMenuThen(pickAndUpload)}
                    style={{ paddingHorizontal: 14, paddingVertical: 12 }}
                  >
                    <Text style={{ color: "#16a34a", fontWeight: "700" }}>
                      + Upload tài liệu
                    </Text>
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            </Modal>
          </>
        )}
      </View>

      {/* Filters */}
      <View style={{ paddingHorizontal: 16, gap: 10, paddingBottom: 8 }}>
        <TextInput
          placeholder="Tìm tài liệu / thư mục…"
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
          onSubmitEditing={reloadAll}
          style={{
            height: 44,
            paddingHorizontal: 12,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: "#e5e7eb",
            backgroundColor: "#f9fafb",
          }}
        />

        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchableOpacity
            onPress={quickToday}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 10,
              backgroundColor: "#e5f0ff",
            }}
          >
            <Text style={{ color: "#2563eb", fontWeight: "600" }}>Hôm nay</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={quick7Days}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 10,
              backgroundColor: "#f3f4f6",
            }}
          >
            <Text style={{ color: "#111827", fontWeight: "600" }}>7 ngày</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={quickThisMonth}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 10,
              backgroundColor: "#f3f4f6",
            }}
          >
            <Text style={{ color: "#111827", fontWeight: "600" }}>
              Tháng này
            </Text>
          </TouchableOpacity>

          {(fromDate || toDate) && (
            <TouchableOpacity
              onPress={() => {
                setFromDate(null);
                setToDate(null);
                reloadAll();
              }}
              style={{
                marginLeft: "auto",
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 10,
                backgroundColor: "#fee2e2",
              }}
            >
              <Text style={{ color: "#dc2626", fontWeight: "700" }}>
                Xoá lọc
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            onPress={async () => {
              Keyboard.dismiss();
              await waitForUIIdle();
              setPicker("from");
            }}
            style={{
              flex: 1,
              height: 44,
              paddingHorizontal: 12,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: "#e5e7eb",
              backgroundColor: "#f9fafb",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: fromDate ? "#111827" : "#9ca3af" }}>
              {fromDate ? fmtDate(fromDate) : "Từ ngày"}
            </Text>
          </Pressable>

          <Pressable
            onPress={async () => {
              Keyboard.dismiss();
              await waitForUIIdle();
              setPicker("to");
            }}
            style={{
              flex: 1,
              height: 44,
              paddingHorizontal: 12,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: "#e5e7eb",
              backgroundColor: "#f9fafb",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: toDate ? "#111827" : "#9ca3af" }}>
              {toDate ? fmtDate(toDate) : "Đến ngày"}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Single DatePicker */}
      {picker !== "none" && (
        <DateTimePicker
          value={
            picker === "from" ? fromDate ?? new Date() : toDate ?? new Date()
          }
          mode="date"
          display={Platform.OS === "ios" ? "inline" : "default"}
          onChange={(_, d) => {
            setPicker("none");
            if (!d) return;
            if (picker === "from") {
              setFromDate(d);
              if (toDate && d > toDate) setToDate(d);
            } else {
              setToDate(d);
              if (fromDate && d < fromDate) setFromDate(d);
            }
            reloadAll();
          }}
        />
      )}

      {/* Subfolders */}
      <View style={{ paddingHorizontal: 16 }}>
        <Text style={{ fontSize: 16, fontWeight: "700", marginBottom: 8 }}>
          Thư mục con
        </Text>
        {loadingSubs ? (
          <Text style={{ color: "#6b7280", marginBottom: 8 }}>Đang tải…</Text>
        ) : subs.length === 0 ? (
          <Text style={{ color: "#6b7280", marginBottom: 8 }}>
            {query.trim()
              ? "Không có thư mục con phù hợp."
              : "Chưa có thư mục con."}
          </Text>
        ) : (
          subs.map((f) => (
            <View
              key={f.id}
              style={{
                paddingVertical: 12,
                borderBottomWidth: 1,
                borderBottomColor: "#f1f5f9",
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <TouchableOpacity
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                }}
                onPress={() => onOpenFolder(f.id, f.name)}
              >
                <Text style={{ fontSize: 18 }}>📁</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "600", fontSize: 16 }}>
                    {f.name}
                  </Text>
                  <Text style={{ color: "#6b7280", marginTop: 2 }}>
                    {new Date(f.updated_at).toLocaleString()}
                  </Text>
                </View>
              </TouchableOpacity>

              {isAdmin && (
                <>
                  <TouchableOpacity
                    onPress={() => renameSubfolder(f)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 10,
                      backgroundColor: "#fff7e6",
                    }}
                  >
                    <Text style={{ color: "#d97706", fontWeight: "600" }}>
                      Đổi tên
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => deleteSubfolder(f)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 10,
                      backgroundColor: "#ffecec",
                    }}
                  >
                    <Text style={{ color: "#dc2626", fontWeight: "600" }}>
                      Xoá
                    </Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          ))
        )}
      </View>

      {/* Documents */}
      <FlatList
        data={docs}
        keyExtractor={(i) => i.id}
        refreshControl={
          <RefreshControl refreshing={loadingDocs} onRefresh={reloadAll} />
        }
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 8,
          paddingBottom: 24,
        }}
        ListHeaderComponent={
          <Text style={{ fontSize: 16, fontWeight: "700", marginBottom: 8 }}>
            Tài liệu
          </Text>
        }
        ListEmptyComponent={
          !loadingDocs ? (
            <View style={{ paddingTop: 24, alignItems: "center" }}>
              <Text style={{ color: "#6b7280", textAlign: "center" }}>
                {query.trim()
                  ? "Không có tài liệu phù hợp."
                  : "Chưa có tài liệu."}
              </Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <View
            style={{
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderBottomColor: "#f1f5f9",
            }}
          >
            <TouchableOpacity
              onPress={() => previewDoc(item)}
              style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            >
              <Text style={{ fontSize: 18 }}>
                {iconForFile(item.mime_type, item.title)}
              </Text>
              <View style={{ flex: 1 }}>
                <Text
                  style={{ fontWeight: "600", fontSize: 16 }}
                  numberOfLines={2}
                >
                  {item.title}
                </Text>
                <Text style={{ color: "#6b7280", marginTop: 4 }}>
                  {new Date(item.updated_at).toLocaleString()}
                </Text>
              </View>
            </TouchableOpacity>

            <View style={{ flexDirection: "row", gap: 12, marginTop: 8 }}>
              <TouchableOpacity
                onPress={() => previewDoc(item)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 10,
                  backgroundColor: "#e5f0ff",
                }}
              >
                <Text style={{ color: "#2563eb", fontWeight: "600" }}>Xem</Text>
              </TouchableOpacity>

              {isAdmin && (
                <>
                  <TouchableOpacity
                    onPress={() => openRename(item)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 10,
                      backgroundColor: "#fff7e6",
                    }}
                  >
                    <Text style={{ color: "#d97706", fontWeight: "600" }}>
                      Đổi tên
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => deleteDoc(item)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 10,
                      backgroundColor: "#ffecec",
                    }}
                  >
                    <Text style={{ color: "#dc2626", fontWeight: "600" }}>
                      Xoá
                    </Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        )}
      />

      {/* Rename modal */}
      <Modal
        transparent
        visible={editOpen}
        animationType="fade"
        onRequestClose={() => setEditOpen(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.3)",
            justifyContent: "center",
            padding: 24,
          }}
        >
          <View
            style={{
              backgroundColor: "#fff",
              borderRadius: 12,
              padding: 16,
              gap: 12,
            }}
          >
            <Text style={{ fontWeight: "700", fontSize: 16 }}>
              Đổi tên file
            </Text>
            <TextInput
              placeholder="Tên hiển thị (không cần đuôi)"
              value={nameInput}
              onChangeText={setNameInput}
              style={{
                height: 44,
                paddingHorizontal: 12,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: "#e5e7eb",
                backgroundColor: "#f9fafb",
              }}
            />
            <View
              style={{
                flexDirection: "row",
                justifyContent: "flex-end",
                gap: 12,
              }}
            >
              <TouchableOpacity onPress={() => setEditOpen(false)}>
                <Text>Huỷ</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={saveRename}>
                <Text style={{ color: "#2563eb", fontWeight: "700" }}>Lưu</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Permissions bottom sheet */}
      <Modal
        transparent
        visible={permOpen}
        animationType="slide"
        onRequestClose={() => setPermOpen(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.25)",
            justifyContent: "flex-end",
          }}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            keyboardVerticalOffset={24}
          >
            <View
              style={{
                backgroundColor: "#fff",
                borderTopLeftRadius: 16,
                borderTopRightRadius: 16,
                padding: 16,
                maxHeight: "100%",
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Text style={{ fontSize: 18, fontWeight: "700" }}>
                  Quyền truy cập
                </Text>
                <TouchableOpacity onPress={() => setPermOpen(false)}>
                  <Text style={{ color: "#2563eb", fontWeight: "700" }}>
                    Đóng
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Add by email */}
              <View style={{ marginTop: 12, gap: 8 }}>
                <TextInput
                  placeholder="Email thành viên…"
                  value={newEmail}
                  onChangeText={setNewEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={{
                    height: 44,
                    paddingHorizontal: 12,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: "#e5e7eb",
                    backgroundColor: "#f9fafb",
                  }}
                />

                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                >
                  {(["read", "write", "owner"] as const).map((a) => (
                    <TouchableOpacity
                      key={a}
                      onPress={() => setNewAccess(a)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: newAccess === a ? "#2563eb" : "#e5e7eb",
                        backgroundColor: newAccess === a ? "#e5f0ff" : "#fff",
                      }}
                    >
                      <Text
                        style={{
                          color: newAccess === a ? "#2563eb" : "#111827",
                          fontWeight: "600",
                        }}
                      >
                        {a}
                      </Text>
                    </TouchableOpacity>
                  ))}

                  <TouchableOpacity
                    onPress={addMemberByEmail}
                    style={{
                      marginLeft: "auto",
                      backgroundColor: "#eaf7ee",
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      borderRadius: 10,
                    }}
                  >
                    <Text style={{ color: "#16a34a", fontWeight: "700" }}>
                      + Thêm
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Current perms */}
              <ScrollView style={{ marginTop: 12 }}>
                {permLoading ? (
                  <Text style={{ color: "#6b7280" }}>Đang tải…</Text>
                ) : perms.length === 0 ? (
                  <Text style={{ color: "#6b7280" }}>
                    Chưa có phân quyền nào.
                  </Text>
                ) : (
                  perms.map((p) => (
                    <View
                      key={p.id}
                      style={{
                        paddingVertical: 12,
                        borderBottomWidth: 1,
                        borderBottomColor: "#f1f5f9",
                      }}
                    >
                      <Text style={{ fontWeight: "600" }}>
                        {p.email ?? p.user_id}
                      </Text>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 8,
                          marginTop: 8,
                        }}
                      >
                        {(["read", "write", "owner"] as const).map((a) => (
                          <TouchableOpacity
                            key={a}
                            onPress={() => changeAccess(p.user_id, a)}
                            style={{
                              paddingHorizontal: 12,
                              paddingVertical: 6,
                              borderRadius: 10,
                              borderWidth: 1,
                              borderColor:
                                p.access === a ? "#2563eb" : "#e5e7eb",
                              backgroundColor:
                                p.access === a ? "#e5f0ff" : "#fff",
                            }}
                          >
                            <Text
                              style={{
                                color: p.access === a ? "#2563eb" : "#111827",
                                fontWeight: "600",
                              }}
                            >
                              {a}
                            </Text>
                          </TouchableOpacity>
                        ))}
                        <TouchableOpacity
                          onPress={() => removePerm(p.user_id)}
                          style={{
                            marginLeft: "auto",
                            paddingHorizontal: 12,
                            paddingVertical: 6,
                            borderRadius: 10,
                            backgroundColor: "#ffecec",
                          }}
                        >
                          <Text style={{ color: "#dc2626", fontWeight: "700" }}>
                            Xoá
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Viewer */}
      <DocViewer
        visible={viewer.open}
        title={viewer.title}
        url={viewer.url}
        onClose={() => setViewer({ open: false, title: "", url: "" })}
      />
    </SafeAreaView>
  );
}
