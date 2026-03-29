"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useSession, signIn, signOut } from "next-auth/react";
import { Button, Avatar } from "@blackdog/ui";
import { useCartStore } from "@/lib/cartStore";

export function Navbar() {
  const { data: session, status } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);

  const cartItemCount = useCartStore((s) => s.getItemCount());

  useEffect(() => {
    setMounted(true);
  }, []);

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
    <nav className="sticky top-0 z-50 border-b border-gray-200/50 dark:border-gray-800/50 bg-white/80 dark:bg-gray-950/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 transition-opacity hover:opacity-80">
          <svg className="h-7 w-7 text-indigo-600" viewBox="0 0 24 24" fill="none" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3.744a.75.75 0 0 1 .75.75v2.003c.453-.501 1.079-.84 1.795-.924a4.006 4.006 0 0 1 3.822 1.77 4.006 4.006 0 0 1 3.823-1.77c.716.084 1.342.423 1.795.924V4.494a.75.75 0 0 1 1.5 0v4.5a4.5 4.5 0 0 1-4.5 4.5h-.75v5.25a2.25 2.25 0 0 1-2.25 2.25h-.75a2.25 2.25 0 0 1-2.25-2.25v-5.25h-.75a4.5 4.5 0 0 1-4.5-4.5v-4.5a.75.75 0 0 1 .75-.75Z" />
          </svg>
          <span className="text-xl font-bold text-gray-900 dark:text-white">
            BlackDog
          </span>
        </Link>

        {/* Navigation Links */}
        <div className="hidden items-center gap-8 md:flex">
          <Link
            href="/projects"
            className="text-sm font-medium text-gray-500 dark:text-gray-400 transition-colors hover:text-gray-900 dark:hover:text-white"
          >
            Projects
          </Link>
          <Link
            href="/cart"
            className="relative text-sm font-medium text-gray-500 dark:text-gray-400 transition-colors hover:text-gray-900 dark:hover:text-white"
          >
            Cart
            {mounted && cartItemCount > 0 && (
              <span className="absolute -right-5 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">
                {cartItemCount > 99 ? "99+" : cartItemCount}
              </span>
            )}
          </Link>
          <Link
            href="/orders"
            className="text-sm font-medium text-gray-500 dark:text-gray-400 transition-colors hover:text-gray-900 dark:hover:text-white"
          >
            Orders
          </Link>
        </div>

        {/* User Section */}
        <div className="flex items-center gap-3">
          {status === "loading" && (
            <div className="h-8 w-8 animate-pulse rounded-full bg-gray-200 dark:bg-gray-700" />
          )}

          {status === "unauthenticated" && (
            <Button size="sm" onClick={() => signIn()} className="font-medium">
              Sign In
            </Button>
          )}

          {status === "authenticated" && session?.user && (
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                className="flex items-center gap-2 rounded-full p-1 transition-colors hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <Avatar
                  src={session.user.image ?? undefined}
                  fallback={session.user.name?.[0] ?? "U"}
                  size="sm"
                />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-full mt-2 w-52 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 py-1 shadow-xl shadow-black/5 animate-scale-in">
                  <div className="border-b border-gray-100 dark:border-gray-800 px-4 py-3">
                    <p className="text-sm font-semibold text-gray-900 dark:text-white">
                      {session.user.name}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{session.user.email}</p>
                  </div>
                  <div className="py-1">
                    <Link
                      href="/projects"
                      className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 md:hidden"
                      onClick={() => setMenuOpen(false)}
                    >
                      Projects
                    </Link>
                    <Link
                      href="/orders"
                      className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                      onClick={() => setMenuOpen(false)}
                    >
                      Orders
                    </Link>
                    <Link
                      href="/cart"
                      className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 md:hidden"
                      onClick={() => setMenuOpen(false)}
                    >
                      Cart
                    </Link>
                  </div>
                  <div className="border-t border-gray-100 dark:border-gray-800 py-1">
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        signOut();
                      }}
                      className="block w-full px-4 py-2 text-left text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
