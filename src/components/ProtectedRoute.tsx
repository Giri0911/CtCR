"use client";

import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useNavigate } from "../next-router-compat";

export default function ProtectedRoute({
  accountType,
  children
}: {
  accountType?: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const [authorized] = useState(() => {
    if (typeof sessionStorage === "undefined") return false;
    const token = sessionStorage.getItem("campusxcompany.token");
    if (!token) return false;
    try {
      const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      if (payload.exp && payload.exp * 1000 <= Date.now()) {
        sessionStorage.removeItem("campusxcompany.token");
        sessionStorage.removeItem("campusxcompany.email");
        return false;
      }
      return true;
    } catch {
      sessionStorage.removeItem("campusxcompany.token");
      sessionStorage.removeItem("campusxcompany.email");
      return false;
    }
  });
  const tokenAccountType = useMemo(() => {
    if (typeof sessionStorage === "undefined") return null;
    const token = sessionStorage.getItem("campusxcompany.token");
    if (!token) return null;
    try {
      const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      return payload.accountType || null;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (authorized) return;
    navigate("/login", { replace: true });
  }, [authorized, navigate]);

  useEffect(() => {
    if (accountType && tokenAccountType && tokenAccountType !== accountType) {
      navigate("/login", { replace: true });
    }
  }, [accountType, navigate, tokenAccountType]);

  if (!authorized) return null;

  if (accountType && tokenAccountType !== accountType) return null;

  return children;
}
