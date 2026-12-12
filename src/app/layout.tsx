import type { Metadata } from 'next';
import { ThemeProvider } from '@/components/ThemeProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'ImpactFlow — Simple, Secure To-Do Lists',
  description:
    'Organize your tasks across lists with due dates, filters, and secure MongoDB-backed account sync.',
};

const themeInitScript = `
(function () {
  try {
    var stored = localStorage.getItem('taskflow-theme');
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (stored === 'dark' || (!stored && prefersDark)) {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors"
      >
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
