"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useSession, signIn, signOut } from "next-auth/react";
import { Button, Avatar } from "@blackdog/ui";
import { trpc } from "@/lib/trpc";

export function Navbar() {
  const { data: session, status } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const { data: cartData } = trpc.cart.getItemCount.useQuery(undefined, {
    enabled: status === "authenticated",
  });

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <nav className="sticky top-0 z-50 border-b border-border bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2">
          <span className="text-2xl font-bold text-primary">BlackDog</span>
        </Link>

        {/* Navigation Links */}
        <div className="hidden items-center gap-6 md:flex">
          <Link
            href="/projects"
            className="text-sm font-medium text-gray-600 transition-colors hover:text-gray-900"
          >
            Projects
          </Link>
          <Link
            href="/cart"
            className="relative text-sm font-medium text-gray-600 transition-colors hover:text-gray-900"
          >
            Cart
            {cartData && cartData.count > 0 && (
              <span className="absolute -right-4 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">
                {cartData.count}
              </span>
            )}
          </Link>
        </div>

        {/* User Section */}
        <div className="flex items-center gap-3">
          {status === "loading" && (
            <div className="h-8 w-8 animate-pulse rounded-full bg-gray-200" />
          )}

          {status === "unauthenticated" && (
            <Button size="sm" onClick={() => signIn()}>
              Sign In
            </Button>
          )}

          {status === "authenticated" && session?.user && (
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                className="flex items-center gap-2 rounded-full p-1 transition-colors hover:bg-gray-100"
              >
                <Avatar
                  src={session.user.image ?? undefined}
                  fallback={session.user.name?.[0] ?? "U"}
                  size="sm"
                />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-full mt-2 w-48 rounded-lg border border-border bg-white py-1 shadow-lg animate-scale-in">
                  <div className="border-b border-border px-4 py-2">
                    <p className="text-sm font-medium text-gray-900">
                      {session.user.name}
                    </p>
                    <p className="text-xs text-gray-500">{session.user.email}</p>
                  </div>
                  <Link
                    href="/projects"
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 md:hidden"
                    onClick={() => setMenuOpen(false)}
                  >
                    Projects
                  </Link>
                  <Link
                    href="/orders"
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                    onClick={() => setMenuOpen(false)}
                  >
                    Orders
                  </Link>
                  <Link
                    href="/cart"
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 md:hidden"
                    onClick={() => setMenuOpen(false)}
                  >
                    Cart
                  </Link>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      signOut();
                    }}
                    className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
