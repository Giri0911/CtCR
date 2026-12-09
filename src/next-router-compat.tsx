"use client";

import NextLink from "next/link";
import { usePathname, useRouter, useSearchParams as useNextSearchParams } from "next/navigation";
import {
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useState
} from "react";
import type { ReadonlyURLSearchParams } from "next/navigation";

type LinkProps = {
  to?: string;
  href?: string;
  children?: ReactNode;
  [key: string]: any;
};

export function Link({ to, href, children, ...props }: LinkProps) {
  return (
    <NextLink href={href || to || "/"} {...props as Record<string, never>}>
      {children}
    </NextLink>
  );
}

export function useNavigate() {
  const router = useRouter();
  return (
    to: string | { pathname?: string },
    options: { replace?: boolean; state?: any } = {}
  ) => {
    if (typeof to === "object" && to !== null) {
      const destination: string = to.pathname || "/";
      if (options.replace) router.replace(destination);
      else router.push(destination);
      return;
    }

    const destination: string = typeof to === "string" ? to : "/";
    if (options.replace) router.replace(destination);
    else router.push(destination);
  };
}

export function useLocation() {
  const pathname = usePathname();
  const searchParams = useNextSearchParams();
  const [hash, setHash] = useState("");

  useEffect(() => {
    const updateHash = () => setHash(window.location.hash);
    updateHash();
    window.addEventListener("hashchange", updateHash);
    return () => window.removeEventListener("hashchange", updateHash);
  }, []);

  return {
    pathname,
    search: searchParams.toString() ? `?${searchParams.toString()}` : "",
    hash,
    state: undefined as any
  };
}

export function useSearchParams(): [
  ReadonlyURLSearchParams,
  (
    nextParams:
      | URLSearchParams
      | Record<string, string>
      | ((current: URLSearchParams) => URLSearchParams)
  ) => void
] {
  const searchParams = useNextSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const setSearchParams = (
    nextParams:
      | URLSearchParams
      | Record<string, string>
      | ((current: URLSearchParams) => URLSearchParams)
  ) => {
    const params = typeof nextParams === "function"
      ? nextParams(new URLSearchParams(searchParams.toString()))
      : nextParams instanceof URLSearchParams
        ? nextParams
        : new URLSearchParams(nextParams);
    router.push(`${pathname}?${params.toString()}`);
  };

  return [searchParams, setSearchParams];
}

type LogoutLinkProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children?: ReactNode;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
};

export function LogoutLink({ children = "Logout", className, onClick, ...props }: LogoutLinkProps) {
  const router = useRouter();
  const handleLogout = (event) => {
    onClick?.(event);
    if (event.defaultPrevented) return;
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem("campusxcompany.token");
      sessionStorage.removeItem("campusxcompany.email");
    }
    router.replace("/");
  };
  return (
    <button type="button" className={className} onClick={handleLogout} {...props}>
      {children}
    </button>
  );
}

export function Navigate({ to, replace = false }) {
  const router = useRouter();

  useEffect(() => {
    if (replace) router.replace(to);
    else router.push(to);
  }, [replace, router, to]);

  return null;
}
