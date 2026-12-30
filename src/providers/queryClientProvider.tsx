"use client";

import React, { ReactNode, useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "@/lib/react-query";

import { endLocalSession, SESSION_ENDED_EVENT } from "@/lib/logout";
import {
  AUTHORIZATION_CHECK_MS,
  refreshAuthorization,
} from "@/features/auth/use-authorization-refresh";
import { useAuthStore } from "@/stores/auth-stores";
import { useAxios } from "@/hooks/useAxios";

const QueryProvider = ({ children }: { children: ReactNode }) => {
  const [queryClient] = useState(() => createQueryClient());
  const api = useAxios();
  useEffect(() => {
    const clearCache = () => queryClient.clear();
    const onStorage = (event: StorageEvent) => {
      if (event.key === SESSION_ENDED_EVENT && event.newValue && useAuthStore.getState().isAuthenticated)
        endLocalSession(false);
    };
    const checkOnReturn = () => {
      const authState = useAuthStore.getState();
      if (
        document.visibilityState === "visible" &&
        authState.isAuthenticated &&
        authState.isAuthorizationStale(AUTHORIZATION_CHECK_MS)
      ) {
        void refreshAuthorization(api).catch(() => {});
      }
    };
    window.addEventListener(SESSION_ENDED_EVENT, clearCache);
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", checkOnReturn);
    document.addEventListener("visibilitychange", checkOnReturn);
    return () => {
      window.removeEventListener(SESSION_ENDED_EVENT, clearCache);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", checkOnReturn);
      document.removeEventListener("visibilitychange", checkOnReturn);
    };
  }, [api, queryClient]);
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

export default QueryProvider;
