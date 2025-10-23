// App.tsx
import React, { useEffect, useState } from "react";
import { ActivityIndicator } from "react-native";
import { supabase } from "./src/lib/supabase";
import SignIn from "./src/screens/SignIn";
import Folders from "./src/screens/Folders";
import DocsInFolder from "./src/screens/DocsInFolder";

type StackItem = { id: string; name?: string };

export default function App() {
  const [session, setSession] = useState<any>(null);
  const [navStack, setNavStack] = useState<StackItem[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loadingRole, setLoadingRole] = useState(true);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) setSession(data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      if (!s) setNavStack([]); // reset stack khi đăng xuất
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    (async () => {
      if (!session?.user) {
        setIsAdmin(false);
        setLoadingRole(false);
        return;
      }
      setLoadingRole(true);
      const { data, error } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", session.user.id)
        .maybeSingle();
      setIsAdmin(!error && (data?.role ?? "") === "admin");
      setLoadingRole(false);
    })();
  }, [session?.user?.id]);

  if (!session) return <SignIn />;
  if (loadingRole) return <ActivityIndicator style={{ marginTop: 40 }} />;

  const current = navStack.length ? navStack[navStack.length - 1] : null;

  if (current) {
    return (
      <DocsInFolder
        folderId={current.id}
        folderName={current.name}
        isAdmin={isAdmin}
        onBack={() => setNavStack((s) => s.slice(0, -1))}
        onOpenFolder={(id, name) => setNavStack((s) => [...s, { id, name }])}
      />
    );
  }

  return (
    <Folders
      isAdmin={isAdmin}
      openFolder={(id, name) => setNavStack([{ id, name }])}
      onSignOut={async () => {
        await supabase.auth.signOut();
      }}
    />
  );
}
