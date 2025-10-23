import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  Alert,
  Modal,
  TextInput,
} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { supabase } from "../../lib/supabase";
import {
  uploadFromDevice,
  moveStorageObject,
  removeStorageObject,
} from "../../lib/storage";

type Row = {
  id: string;
  title: string;
  storage_path: string;
  mime_type: string | null;
  updated_at: string;
};

export default function AdminDocsInFolder({
  folderId,
  folderName,
  onBack,
}: {
  folderId: string;
  folderName: string;
  onBack: () => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [renaming, setRenaming] = useState<Row | null>(null);
  const [renameText, setRenameText] = useState("");

  const load = async () => {
    const { data, error } = await supabase
      .from("documents")
      .select("id,title,storage_path,mime_type,updated_at")
      .eq("folder_id", folderId)
      .order("updated_at", { ascending: false });
    if (error) Alert.alert("Lỗi", error.message);
    setRows((data as any) ?? []);
  };

  useEffect(() => {
    load();
  }, [folderId]);

  const addFile = async () => {
    const pick = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (pick.canceled || !pick.assets?.length) return;
    const a = pick.assets[0];
    try {
      const path = await uploadFromDevice(
        folderId,
        a.uri,
        a.name!,
        a.mimeType ?? undefined
      );
      await supabase.from("documents").insert({
        folder_id: folderId,
        title: a.name,
        storage_path: path,
        mime_type: a.mimeType ?? null,
        size_bytes: a.size ?? null,
      });
      load();
    } catch (e: any) {
      Alert.alert("Lỗi upload", e?.message ?? String(e));
    }
  };

  const startRename = (r: Row) => {
    setRenaming(r);
    setRenameText(r.title);
  };

  const submitRename = async () => {
    if (!renaming) return;
    const newTitle = renameText.trim();
    if (!newTitle || newTitle === renaming.title) {
      setRenaming(null);
      return;
    }
    const newPath = `${folderId}/${newTitle}`;
    try {
      await moveStorageObject(renaming.storage_path, newPath);
      await supabase
        .from("documents")
        .update({ title: newTitle, storage_path: newPath })
        .eq("id", renaming.id);
      setRenaming(null);
      load();
    } catch (e: any) {
      Alert.alert("Lỗi đổi tên", e?.message ?? String(e));
    }
  };

  const deleteFile = async (r: Row) => {
    try {
      await removeStorageObject(r.storage_path);
      await supabase.from("documents").delete().eq("id", r.id);
      load();
    } catch (e: any) {
      Alert.alert("Lỗi xoá file", e?.message ?? String(e));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#fff" }}>
      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", padding: 16 }}>
        <TouchableOpacity onPress={onBack}>
          <Text style={{ color: "#2563eb" }}>← Quay lại</Text>
        </TouchableOpacity>
        <Text style={{ marginLeft: 8, fontWeight: "700", fontSize: 18 }}>
          {folderName}
        </Text>
        <TouchableOpacity
          onPress={addFile}
          style={{
            marginLeft: "auto",
            backgroundColor: "#16a34a",
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 10,
          }}
        >
          <Text style={{ color: "#fff", fontWeight: "600" }}>Thêm file</Text>
        </TouchableOpacity>
      </View>

      {/* List */}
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
            <Text style={{ fontWeight: "600" }}>{item.title}</Text>
            <Text style={{ color: "#6b7280" }}>
              {new Date(item.updated_at).toLocaleString()}
            </Text>
            <View style={{ flexDirection: "row", gap: 12, marginTop: 8 }}>
              <TouchableOpacity
                onPress={() => startRename(item)}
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
                  Alert.alert("Xoá file?", item.title, [
                    { text: "Huỷ" },
                    {
                      text: "Xoá",
                      style: "destructive",
                      onPress: () => deleteFile(item),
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

      {/* Modal rename */}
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
              Đổi tên file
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
