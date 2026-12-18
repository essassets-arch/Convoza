'use client';

import React, { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';

export const ThemeToggle: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const isDark = document.documentElement.classList.contains('dark');
    setTheme(isDark ? 'dark' : 'light');

    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<'dark' | 'light'>;
      if (custom.detail) setTheme(custom.detail);
    };
    window.addEventListener('convoza-theme-change', handleSync);
    return () => window.removeEventListener('convoza-theme-change', handleSync);
  }, []);

  const toggleTheme = () => {
    const nextTheme: 'dark' | 'light' = theme === 'dark' ? 'light' : 'dark';
    const root = document.documentElement;
    root.classList.add('theme-transition');
    root.classList.toggle('dark', nextTheme === 'dark');
    try {
      localStorage.setItem('convoza_theme', nextTheme);
    } catch {}
    setTheme(nextTheme);
    window.dispatchEvent(new CustomEvent('convoza-theme-change', { detail: nextTheme }));
    setTimeout(() => {
      root.classList.remove('theme-transition');
    }, 220);
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={mounted ? `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode` : 'Toggle theme'}
      aria-label="Toggle color theme"
      className={`relative inline-flex items-center justify-center w-9 h-9 rounded-full border border-[#bfe8cb] dark:border-[#bfe8cb]/20 bg-white dark:bg-[#0b331d]/70 text-[#062415] dark:text-[#d5e5db] hover:bg-[#ebf8ef] dark:hover:bg-[#0b331d] transition-colors cursor-pointer overflow-hidden ${className}`}
    >
      <Sun
        className={`w-4 h-4 text-[#b7f578] transition-all duration-300 transform ${
          !mounted || theme === 'dark'
            ? 'rotate-0 scale-100 opacity-100'
            : '-rotate-90 scale-0 opacity-0 absolute'
        }`}
      />
      <Moon
        className={`w-4 h-4 text-[#0b5a1e] transition-all duration-300 transform ${
          mounted && theme === 'light'
            ? 'rotate-0 scale-100 opacity-100'
            : 'rotate-90 scale-0 opacity-0 absolute'
        }`}
      />
    </button>
  );
};
