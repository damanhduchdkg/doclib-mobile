import React from "react";
import {
  Modal,
  SafeAreaView,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { WebView } from "react-native-webview";

export default function DocViewer({
  visible,
  title,
  url,
  onClose,
}: {
  visible: boolean;
  title: string;
  url: string;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} animationType="slide">
      <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
        <View
          style={{
            paddingHorizontal: 16,
            paddingVertical: 8,
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          <TouchableOpacity
            onPress={onClose}
            style={{ paddingVertical: 8, paddingRight: 8 }}
          >
            <Text style={{ color: "#2563eb", fontSize: 18 }}>← Đóng</Text>
          </TouchableOpacity>
          <Text
            style={{ fontSize: 16, fontWeight: "600", marginLeft: 8 }}
            numberOfLines={1}
          >
            {title}
          </Text>
        </View>
        <WebView
          source={{ uri: url }}
          startInLoadingState
          renderLoading={() => (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ActivityIndicator />
            </View>
          )}
        />
      </SafeAreaView>
    </Modal>
  );
}
