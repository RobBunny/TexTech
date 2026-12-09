import { useEffect } from "react";
import { api } from "./api";
import { Auth } from "./auth-context";
import { useResource } from "./useResource";

export function AuthProvider({ children }) {
  const { data: user, setData: setUser, loading, error, reload: refresh } = useResource("/api/auth/me", 401);
  useEffect(() => {
    const expired = () => setUser(null);
    window.addEventListener("textech:session-expired", expired);
    return () => window.removeEventListener("textech:session-expired", expired);
  }, [setUser]);
  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    setUser(null);
  }
  return <Auth.Provider value={{ user, setUser, loading, error, refresh, logout }}>{children}</Auth.Provider>;
}
