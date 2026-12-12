'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  FolderKanban,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { Logo } from './Logo';
import { useTheme } from './ThemeProvider';

const PREVIEW_TASKS = [
  { text: 'Finalize Q4 product roadmap', due: 'Today', overdue: false, done: false },
  { text: 'Send weekly sprint update to team', due: 'Overdue · Yesterday', overdue: true, done: false },
  { text: 'Review design system tokens', due: 'Dec 18', overdue: false, done: false },
  { text: 'Deploy ImpactFlow to production', due: null, overdue: false, done: true },
];

export function LandingPage() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-slate-50 via-white to-indigo-50/40 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-20 backdrop-blur-md bg-white/80 dark:bg-slate-950/80 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <Logo size="sm" />
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              ImpactFlow
            </span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link
              href="/login"
              className="px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Log in
            </Link>
            <Link
              href="/login?mode=signup"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm shadow-indigo-600/20 transition"
            >
              Get started
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-16 sm:pt-20 sm:pb-24">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 text-center lg:text-left">
              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.12]">
                Organize your day.{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-indigo-400 dark:to-violet-400">
                  Finish what matters.
                </span>
              </h1>

              <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-400 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                ImpactFlow keeps your tasks organized across custom lists with due dates,
                drag-and-drop ordering, and automatic email reminders — securely synced
                across every device.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3">
                <Link
                  href="/login?mode=signup"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition"
                >
                  Create free account
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/login"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-6 py-3 text-sm font-semibold text-slate-800 dark:text-slate-200 transition"
                >
                  Sign in to your lists
                </Link>
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" aria-hidden="true" />
                  Synced in the cloud
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-indigo-500" aria-hidden="true" />
                  Private per-user lists
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-violet-500" aria-hidden="true" />
                  Automatic task reminders
                </span>
              </div>
            </div>

            {/* Static Product Preview Card */}
            <div className="lg:col-span-6">
              <div className="relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl shadow-indigo-950/10 p-5 sm:p-6">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-4">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      Sample Workspace
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                      Product Launch
                    </h2>
                  </div>
                  <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/70 px-3 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    3 open
                  </span>
                </div>

                <ul className="space-y-2.5" aria-label="Sample task preview">
                  {PREVIEW_TASKS.map((task) => (
                    <li
                      key={task.text}
                      className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 ${
                        task.done
                          ? 'border-slate-200/70 dark:border-slate-800/70 bg-slate-50 dark:bg-slate-950/40'
                          : task.overdue
                          ? 'border-rose-200 dark:border-rose-900/80 bg-white dark:bg-slate-900'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          task.done
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {task.done && <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium ${
                            task.done
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {task.text}
                        </p>
                        {task.due && (
                          <span
                            className={`mt-1.5 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${
                              task.overdue
                                ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <Calendar className="w-3 h-3" aria-hidden="true" />
                            {task.due}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/40 py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="grid sm:grid-cols-3 gap-6">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4">
                  <FolderKanban className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Focused Lists
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Group work, errands, and personal goals into separate lists with live open-item
                  counts, filters, and drag-and-drop ordering.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
                <div className="w-10 h-10 rounded-xl bg-violet-50 dark:bg-violet-950/70 text-violet-600 dark:text-violet-400 flex items-center justify-center mb-4">
                  <Bell className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Due Dates &amp; Reminders
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Highlight overdue tasks automatically and receive scheduled email reminders when
                  you still have open items waiting.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Secure by Default
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Salted scrypt passwords, HttpOnly database sessions, password reset by email, and
                  strict per-user isolation on every request.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <Logo size="sm" className="w-5 h-5" />
            <span className="font-semibold text-slate-700 dark:text-slate-300">ImpactFlow</span>
            <span>· Simple, secure task management</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-slate-900 dark:hover:text-white transition">
              Log in
            </Link>
            <Link
              href="/login?mode=signup"
              className="hover:text-slate-900 dark:hover:text-white transition"
            >
              Sign up
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
