import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { AppView } from '../types';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onResetToGlobalMap: () => void;
  onPrimaryAction: () => void;
  isSignedIn: boolean;
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'map', label: 'World Map' },
  { id: 'creators', label: 'Creators' },
  { id: 'profile', label: 'My Profile' },
];

export function Header({
  activeView,
  onNavigate,
  onResetToGlobalMap,
  onPrimaryAction,
  isSignedIn,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (view: AppView) => {
    onNavigate(view);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.09] bg-[#080808]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-5 sm:px-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => {
            onResetToGlobalMap();
            setMobileOpen(false);
          }}
          className="font-display text-2xl font-normal tracking-tight text-[#F4F2EE] transition-colors hover:text-[#C9A96E] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A96E]"
        >
          Atelier Atlas
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-8 text-[13px] font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-1 transition-colors duration-200 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A96E] ${
                  isActive
                    ? 'text-[#F4F2EE]'
                    : 'text-[#9A968F] hover:text-[#F4F2EE]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute right-0 -bottom-[21px] left-0 h-px bg-[#C9A96E]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onPrimaryAction();
            }}
            className="hidden sm:inline-flex items-center justify-center bg-[#C9A96E] px-5 py-2 text-xs font-medium text-[#080808] transition-colors duration-200 hover:bg-[#D8BA82] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A96E]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080808]"
          >
            {isSignedIn ? 'Add Project' : 'Sign In'}
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center border border-white/10 text-[#F4F2EE] md:hidden whitespace-nowrap shrink-0"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Compact mobile navigation drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-white/[0.08] bg-[#0B0B0C] px-5 py-4 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`py-2.5 text-left text-sm transition-colors ${
                    isActive
                      ? 'text-[#C9A96E] font-medium'
                      : 'text-[#F4F2EE]/80 hover:text-[#F4F2EE]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onPrimaryAction();
              }}
              className="mt-3 w-full bg-[#C9A96E] px-5 py-3 text-center text-xs font-medium text-[#080808]"
            >
              {isSignedIn ? 'Add Project' : 'Sign In'}
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
