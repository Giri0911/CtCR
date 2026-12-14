"use client";

import { type ReactNode, useEffect, useState } from "react";
import { useNavigate } from "../next-router-compat";

export default function ProtectedRoute({
  accountType,
  children
}: {
  accountType?: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const [authState, setAuthState] = useState({ ready: false, authorized: false, accountType: null });

  useEffect(() => {
    if (authState.ready) return;
    const token = sessionStorage.getItem("campusxcompany.token");
    let authorized = false;
    let tokenAccountType = null;
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
        if (payload.exp && payload.exp * 1000 <= Date.now()) {
          sessionStorage.removeItem("campusxcompany.token");
          sessionStorage.removeItem("campusxcompany.email");
        } else {
          authorized = true;
          tokenAccountType = payload.accountType || null;
        }
      } catch {
        sessionStorage.removeItem("campusxcompany.token");
        sessionStorage.removeItem("campusxcompany.email");
      }
    }
    setAuthState({ ready: true, authorized, accountType: tokenAccountType });
    if (!authorized || (accountType && tokenAccountType !== accountType)) {
      navigate("/login", { replace: true });
    }
  }, [accountType, authState.ready, navigate]);

  if (!authState.ready || !authState.authorized) return null;

  if (accountType && authState.accountType !== accountType) return null;

  return children;
}
