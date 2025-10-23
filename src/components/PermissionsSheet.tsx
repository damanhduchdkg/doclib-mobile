// components/PermissionsSheet.tsx
import React, { useMemo, useState } from "react";
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { supabase } from "../lib/supabase";
import PillButton from "./PillButton";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Row = {
  id: string;
  email: string | null;
  access: "read" | "write" | "owner";
};

type Props = {
  visible: boolean;
  onClose: () => void;
  folderId: string;
  permissions: Row[];
  onReload: () => void;
};

export default function PermissionsSheet({
  visible,
  onClose,
  folderId,
  permissions,
  onReload,
}: Props) {
  const insets = useSafeAreaInsets();
  const [input, setInput] = useState("");
  const [level, setLevel] = useState<Row["access"]>("read");
  const [saving, setSaving] = useState(false);

  const rows = useMemo(() => permissions ?? [], [permissions]);

  const add = async () => {
    const email = input.trim().toLowerCase();
    if (!email) return;

    try {
      setSaving(true);
      // tìm user theo email bên bảng auth.users
      const { data: users, error: uErr } =
        await supabase.auth.admin.listUsers();
      if (uErr) throw uErr;
      const user = users?.users?.find((u) => u.email?.toLowerCase() === email);
      if (!user) {
        Alert.alert(
          "Không tìm thấy email",
          "Email này chưa có tài khoản. Hãy yêu cầu người dùng đăng nhập ít nhất một lần."
        );
        return;
      }
      const user_id = user.id;

      const { error } = await supabase
        .from("permissions")
        .insert({ user_id, folder_id: folderId, access: level });
      if (error) throw error;

      setInput("");
      onReload();
    } catch (e: any) {
      Alert.alert("Lỗi cấp quyền", e?.message ?? String(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (user_id: string) => {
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
              .eq("user_id", user_id)
              .eq("folder_id", folderId);
            if (error) throw error;
            onReload();
          } catch (e: any) {
            Alert.alert("Lỗi xoá quyền", e?.message ?? String(e));
          }
        },
      },
    ]);
  };

  return (
    <Modal
      transparent
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.35)" }}>
          <KeyboardAvoidingView
            style={{ flex: 1, justifyContent: "flex-end" }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
          >
            <View
              style={{
                maxHeight: "88%",
                backgroundColor: "#fff",
                borderTopLeftRadius: 16,
                borderTopRightRadius: 16,
                paddingBottom: insets.bottom || 12,
              }}
            >
              {/* Header */}
              <View
                style={{
                  paddingHorizontal: 16,
                  paddingTop: 12,
                  paddingBottom: 8,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <Text style={{ fontSize: 18, fontWeight: "800" }}>
                  Quyền truy cập
                </Text>
                <TouchableOpacity onPress={onClose}>
                  <Text
                    style={{
                      color: "#2563eb",
                      fontSize: 16,
                      fontWeight: "700",
                    }}
                  >
                    Đóng
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Body scrollable */}
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                  paddingHorizontal: 16,
                  paddingBottom: 16,
                }}
              >
                {/* Add line */}
                <View
                  style={{
                    backgroundColor: "#f9fafb",
                    borderRadius: 12,
                    padding: 12,
                    gap: 10,
                  }}
                >
                  <TextInput
                    placeholder="Email thành viên…"
                    autoCapitalize="none"
                    keyboardType="email-address"
                    returnKeyType="done"
                    value={input}
                    onChangeText={setInput}
                    style={{
                      height: 44,
                      paddingHorizontal: 12,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: "#e5e7eb",
                      backgroundColor: "#fff",
                    }}
                  />
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <PillButton
                      label="read"
                      variant={level === "read" ? "primary" : "ghost"}
                      onPress={() => setLevel("read")}
                    />
                    <PillButton
                      label="write"
                      variant={level === "write" ? "primary" : "ghost"}
                      onPress={() => setLevel("write")}
                    />
                    <PillButton
                      label="owner"
                      variant={level === "owner" ? "primary" : "ghost"}
                      onPress={() => setLevel("owner")}
                    />
                    <PillButton
                      label="+ Thêm"
                      variant="success"
                      onPress={add}
                      disabled={saving || !input.trim()}
                      style={{ marginLeft: "auto" }}
                    />
                  </View>
                </View>

                {/* Current permissions */}
                <View style={{ marginTop: 16 }}>
                  {rows.length === 0 ? (
                    <Text style={{ color: "#6b7280" }}>
                      Chưa có phân quyền nào.
                    </Text>
                  ) : (
                    rows.map((r) => (
                      <View
                        key={r.id}
                        style={{
                          paddingVertical: 10,
                          borderBottomWidth: 1,
                          borderBottomColor: "#f1f5f9",
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 10,
                        }}
                      >
                        <Text style={{ flex: 1 }} numberOfLines={1}>
                          {r.email ?? r.id}
                        </Text>
                        <PillButton label={r.access} />
                        <PillButton
                          label="Xoá"
                          variant="primary"
                          onPress={() => remove(r.id)}
                          textStyle={{ color: "#dc2626" }}
                          style={{ backgroundColor: "#ffecec" }}
                        />
                      </View>
                    ))
                  )}
                </View>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}
