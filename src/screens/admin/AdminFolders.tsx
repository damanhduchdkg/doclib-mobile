import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  Alert,
  Modal,
} from "react-native";
import { supabase } from "../../lib/supabase";

type Folder = { id: string; name: string; updated_at: string };

export default function AdminFolders({
  openFolder,
  onClose,
}: {
  openFolder: (id: string, name: string) => void;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<Folder[]>([]);
  const [name, setName] = useState("");

  // modal rename (fallback cho Android vì Alert.prompt không có)
  const [renaming, setRenaming] = useState<Folder | null>(null);
  const [renameText, setRenameText] = useState("");

  const load = async () => {
    const { data, error } = await supabase
      .from("folders")
      .select("id,name,updated_at")
      .order("updated_at", { ascending: false });
    if (error) Alert.alert("Lỗi", error.message);
    setRows((data as any) ?? []);
  };

  useEffect(() => {
    load();
  }, []);

  const createFolder = async () => {
    if (!name.trim()) return;
    const { error } = await supabase
      .from("folders")
      .insert({ name: name.trim() });
    if (error) Alert.alert("Lỗi tạo folder", error.message);
    setName("");
    load();
  };

  const renameFolder = async (id: string, newName: string) => {
    const { error } = await supabase
      .from("folders")
      .update({ name: newName })
      .eq("id", id);
    if (error) Alert.alert("Lỗi đổi tên", error.message);
    load();
  };

  const deleteFolder = async (f: Folder) => {
    // Lấy các documents thuộc folder
    const { data: docs, error: e2 } = await supabase
      .from("documents")
      .select("id, storage_path")
      .eq("folder_id", f.id);
    if (e2) {
      Alert.alert("Lỗi", e2.message);
      return;
    }

    // Xoá object storage trước (nếu có)
    if (docs && docs.length) {
      const paths = docs.map((d: any) => d.storage_path).filter(Boolean);
      if (paths.length) {
        const { error: e3 } = await supabase.storage.from("docs").remove(paths);
        if (e3) {
          Alert.alert("Lỗi xoá file", e3.message);
          return;
        }
      }
      // Xoá document rows
      const { error: e4 } = await supabase
        .from("documents")
        .delete()
        .in(
          "id",
          docs.map((d: any) => d.id)
        );
      if (e4) {
        Alert.alert("Lỗi xoá doc", e4.message);
        return;
      }
    }

    // Xoá folder
    const { error } = await supabase.from("folders").delete().eq("id", f.id);
    if (error) Alert.alert("Lỗi xoá folder", error.message);
    load();
  };

  const openRenameModal = (f: Folder) => {
    setRenaming(f);
    setRenameText(f.name);
  };

  const submitRename = () => {
    if (!renaming) return;
    const newName = renameText.trim();
    if (!newName || newName === renaming.name) {
      setRenaming(null);
      return;
    }
    renameFolder(renaming.id, newName);
    setRenaming(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#fff" }}>
      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", padding: 16 }}>
        <TouchableOpacity onPress={onClose}>
          <Text style={{ color: "#2563eb" }}>← Quay lại</Text>
        </TouchableOpacity>
        <Text style={{ marginLeft: 8, fontWeight: "700", fontSize: 18 }}>
          Quản trị thư mục
        </Text>
      </View>

      {/* Tạo folder */}
      <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TextInput
            placeholder="Tên thư mục mới…"
            value={name}
            onChangeText={setName}
            style={{
              flex: 1,
              height: 44,
              borderWidth: 1,
              borderColor: "#e5e7eb",
              borderRadius: 12,
              paddingHorizontal: 12,
            }}
          />
          <TouchableOpacity
            onPress={createFolder}
            style={{
              paddingHorizontal: 14,
              justifyContent: "center",
              backgroundColor: "#2563eb",
              borderRadius: 12,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "600" }}>Thêm</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Danh sách folder */}
      <FlatList
        data={rows}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 16 }}
        renderItem={({ item }) => (
          <View
            style={{
              paddingVertical: 12,
              borderBottomWidth: 1,
              borderBottomColor: "#f1f5f9",
            }}
          >
            <TouchableOpacity onPress={() => openFolder(item.id, item.name)}>
              <Text style={{ fontWeight: "600", fontSize: 16 }}>
                {item.name}
              </Text>
              <Text style={{ color: "#6b7280" }}>
                {new Date(item.updated_at).toLocaleString()}
              </Text>
            </TouchableOpacity>
            <View style={{ flexDirection: "row", gap: 12, marginTop: 8 }}>
              <TouchableOpacity
                onPress={() => openRenameModal(item)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  backgroundColor: "#e5f0ff",
                  borderRadius: 10,
                }}
              >
                <Text style={{ color: "#2563eb" }}>Đổi tên</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() =>
                  Alert.alert("Xoá thư mục?", item.name, [
                    { text: "Huỷ" },
                    {
                      text: "Xoá",
                      style: "destructive",
                      onPress: () => deleteFolder(item),
                    },
                  ])
                }
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  backgroundColor: "#fee2e2",
                  borderRadius: 10,
                }}
              >
                <Text style={{ color: "#dc2626" }}>Xoá</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />

      {/* Modal rename (cross-platform) */}
      <Modal visible={!!renaming} transparent animationType="fade">
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.3)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            style={{
              width: "90%",
              maxWidth: 420,
              backgroundColor: "#fff",
              borderRadius: 12,
              padding: 16,
            }}
          >
            <Text style={{ fontWeight: "700", fontSize: 16, marginBottom: 8 }}>
              Đổi tên thư mục
            </Text>
            <TextInput
              value={renameText}
              onChangeText={setRenameText}
              style={{
                height: 44,
                borderWidth: 1,
                borderColor: "#e5e7eb",
                borderRadius: 10,
                paddingHorizontal: 12,
              }}
            />
            <View
              style={{
                flexDirection: "row",
                gap: 12,
                marginTop: 12,
                justifyContent: "flex-end",
              }}
            >
              <TouchableOpacity onPress={() => setRenaming(null)}>
                <Text>Huỷ</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={submitRename}>
                <Text style={{ color: "#2563eb", fontWeight: "600" }}>Lưu</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
