import { apiUrl } from "@/lib/api-url";
import axios from "axios";
import { useAuthStore } from "@/stores/auth-stores";
import { useEntityWorkspaceStore } from "@/features/entity-workspace/store";
import { clearAuthMarkerCookie } from "@/lib/security/auth-cookie";


export const SESSION_ENDED_EVENT = "villeto:session-ended";

export async function logoutAndRedirect() {
  try {
    await axios.post(apiUrl("auth/logout"), {}, { withCredentials: true, timeout: 15000 });
  } catch {
    const { toast } = await import("sonner");
    toast.error("Sign-out could not be confirmed. Please try again.");
    return;
  }
  endLocalSession();
}

export function endLocalSession(notifyOtherTabs = true) {
  if (typeof window === "undefined") return;
  useAuthStore.getState().logout();
  
  try { 
    // Tab storage can also contain receipts, directory imports and unfinished reports.
    sessionStorage.clear();
    localStorage.removeItem('auth-storage'); // clean up any legacy data
  } catch {}

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (
        key?.startsWith("expense-status-") ||
        key?.startsWith("villeto_") ||
        key?.startsWith("line_item_staging:") ||
        key?.startsWith("bill_line_item_staging:") ||
        key === "personal-expenses"
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
  } catch {}
  
  clearAuthMarkerCookie();
  
  useEntityWorkspaceStore.getState().reset(null);
  window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
  if (notifyOtherTabs) {
    try { localStorage.setItem(SESSION_ENDED_EVENT, String(Date.now())); } catch {}
  }
  if (window.location.pathname !== "/login") window.location.replace("/login");
}
