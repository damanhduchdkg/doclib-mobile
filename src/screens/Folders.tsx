// src/screens/Folders.tsx
import React, { useCallback, useEffect, useState } from "react";
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  RefreshControl,
  Alert,
} from "react-native";
import { supabase } from "../lib/supabase";

type Row = {
  id: string;
  name: string;
  updated_at: string;
};

export default function Folders({
  openFolder,
  isAdmin = false,
  onSignOut,
}: {
  openFolder: (id: string, name?: string) => void;
  isAdmin?: boolean;
  onSignOut?: () => void;
}) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    let query = supabase
      .from("folders")
      .select("id,name,updated_at")
      .is("parent_id", null) // ✅ chỉ thư mục cha
      .order("updated_at", { ascending: false })
      .limit(200);

    if (q) query = query.ilike("name", `%${q}%`);

    const { data, error } = await query;
    if (error) Alert.alert("Lỗi tải thư mục", error.message);
    setRows((data as Row[]) ?? []);
    setLoading(false);
  }, [q]);

  useEffect(() => {
    load();
  }, [load]);

  // == Admin actions ==
  const createRoot = async (nameRaw?: string) => {
    const name = (nameRaw ?? "").trim();
    if (!name) return;
    const { error } = await supabase
      .from("folders")
      .insert({ name, parent_id: null }); // ✅ tạo thư mục cha
    if (error) Alert.alert("Tạo thư mục lỗi", error.message);
    load();
  };

  const renameFolder = async (f: Row, nameRaw?: string) => {
    const name = (nameRaw ?? "").trim();
    if (!name) return;
    const { error } = await supabase
      .from("folders")
      .update({ name })
      .eq("id", f.id);
    if (error) Alert.alert("Đổi tên lỗi", error.message);
    load();
  };

  const deleteFolder = async (f: Row) => {
    Alert.alert("Xoá thư mục", `Xoá "${f.name}"?`, [
      { text: "Huỷ" },
      {
        text: "Xoá",
        style: "destructive",
        onPress: async () => {
          const { error } = await supabase
            .from("folders")
            .delete()
            .eq("id", f.id);
          if (error) Alert.alert("Xoá lỗi", error.message);
          load();
        },
      },
    ]);
  };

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
        <Text style={{ fontSize: 28, fontWeight: "800" }}>Thư mục</Text>
        <TouchableOpacity onPress={onSignOut}>
          <Text style={{ color: "#2563eb", fontSize: 16, fontWeight: "700" }}>
            Đăng xuất
          </Text>
        </TouchableOpacity>
      </View>

      {/* Add root folder */}
      {isAdmin && (
        <View style={{ paddingHorizontal: 16, marginBottom: 8 }}>
          <TouchableOpacity
            onPress={() => {
              const n: string | null =
                typeof prompt === "function"
                  ? prompt("Tên thư mục mới?")
                  : null;
              createRoot(n ?? undefined); // tránh TS: null -> undefined
            }}
            style={{
              alignSelf: "flex-start",
              backgroundColor: "#eaf7ee",
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 12,
            }}
          >
            <Text style={{ color: "#16a34a", fontWeight: "700" }}>
              + Thư mục mới
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Search */}
      <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
        <TextInput
          placeholder="Tìm folder..."
          value={q}
          onChangeText={setQ}
          returnKeyType="search"
          onSubmitEditing={load}
          style={{
            height: 44,
            paddingHorizontal: 12,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: "#e5e7eb",
            backgroundColor: "#f9fafb",
          }}
        />
      </View>

      {/* List */}
      <FlatList
        data={rows}
        keyExtractor={(i) => i.id}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={load} />
        }
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
        ListEmptyComponent={
          !loading ? (
            <View style={{ paddingTop: 48, alignItems: "center" }}>
              <Text style={{ color: "#6b7280", textAlign: "center" }}>
                Chưa có thư mục hiển thị.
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
              onPress={() => openFolder(item.id, item.name)}
              style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            >
              <Text style={{ fontSize: 18 }}>📁</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "700", fontSize: 16 }}>
                  {item.name}
                </Text>
                <Text style={{ color: "#6b7280", marginTop: 4 }}>
                  {new Date(item.updated_at).toLocaleString()}
                </Text>
              </View>
            </TouchableOpacity>

            {isAdmin && (
              <View style={{ flexDirection: "row", gap: 12, marginTop: 8 }}>
                <TouchableOpacity
                  onPress={() => {
                    const n: string | null =
                      typeof prompt === "function"
                        ? prompt("Tên mới?", item.name)
                        : null;
                    renameFolder(item, n ?? undefined);
                  }}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 10,
                    backgroundColor: "#e5f0ff",
                  }}
                >
                  <Text style={{ color: "#2563eb", fontWeight: "600" }}>
                    Đổi tên
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => deleteFolder(item)}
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
              </View>
            )}
          </View>
        )}
      />
    </SafeAreaView>
  );
}
