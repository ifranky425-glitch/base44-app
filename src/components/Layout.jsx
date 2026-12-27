import React from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Sprout } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { Button } from '@/components/ui/button';

export default function Layout() {
  const { user, logout } = useAuth();

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-20 border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Sprout className="h-5 w-5" />
            </span>
            <span className="leading-tight">
              <span className="block font-heading text-lg font-semibold tracking-tight">
                Rebridge
              </span>
              <span className="hidden text-[10px] uppercase tracking-[0.18em] text-muted-foreground sm:block">
                Reconnection, at your pace
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-3 text-sm">
            {user ? (
              <>
                <span className="hidden max-w-[14rem] truncate text-muted-foreground sm:block">
                  {user.full_name || user.email}
                </span>
                <Button variant="ghost" size="sm" onClick={() => logout()}>
                  Sign out
                </Button>
              </>
            ) : (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/login">Sign in</Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border/70 bg-secondary/40">
        <div className="mx-auto w-full max-w-5xl space-y-2 px-4 py-8 text-xs leading-relaxed text-muted-foreground sm:px-6">
          <p>
            Rebridge is a reflective journaling space. It is not therapy, diagnosis, or
            crisis support, and its insights are a starting point for your own thinking.
          </p>
          <p>
            If you are in danger or thinking about harming yourself, contact your local
            emergency number or someone you trust right now.
          </p>
        </div>
      </footer>
    </div>
  );
}