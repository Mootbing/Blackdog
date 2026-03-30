"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signIn, signOut } from "next-auth/react";
import { Button, Avatar } from "@blackdog/ui";
export function Navbar() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Hide navbar on editor pages for fullscreen experience
  if (pathname?.startsWith("/editor")) return null;

  return (
    <nav className="sticky top-0 z-50 border-b border-[#ebebeb] bg-white">
      <div className="mx-auto flex h-20 max-w-[1120px] items-center justify-between px-6 lg:px-10">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5 transition-opacity hover:opacity-80">
          <img src="/dog-icon.svg" alt="BlackDog" className="h-7 w-7" />
          <span className="text-xl font-semibold text-[#222222] tracking-tight">
            BlackDog
          </span>
        </Link>

        {/* User Section */}
        <div className="flex items-center gap-3">
          {status === "loading" && (
            <div className="h-8 w-8 animate-pulse rounded-full bg-[#ebebeb]" />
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
                className="flex items-center gap-2 rounded-full border border-[#dddddd] p-1 transition-shadow hover:shadow-md"
              >
                <Avatar
                  src={session.user.image ?? undefined}
                  fallback={session.user.name?.[0] ?? "U"}
                  size="sm"
                />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-full mt-2 w-52 rounded-xl border border-[#dddddd] bg-white py-1 shadow-lg animate-scale-in">
                  <div className="border-b border-[#ebebeb] px-4 py-3">
                    <p className="text-sm font-semibold text-[#222222]">
                      {session.user.name}
                    </p>
                    <p className="text-xs text-[#717171] mt-0.5">{session.user.email}</p>
                  </div>
                  <div className="border-t border-[#ebebeb] py-1">
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        signOut();
                      }}
                      className="block w-full px-4 py-2 text-left text-sm text-[#222222] hover:bg-[#f7f7f7]"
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
