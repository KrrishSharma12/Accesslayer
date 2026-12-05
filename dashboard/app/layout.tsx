import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import './globals.css';

export const metadata: Metadata = {
  title: 'AccessLayer — WCAG 2.2 AA Site Remediation Dashboard',
  description:
    'Scan live websites for WCAG 2.2 AA barriers, preview simulated repairs, inspect code diffs, and export compliance reports.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900 antialiased">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <header className="bg-slate-950 text-white border-b-4 border-amber-500">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
            <Link
              href="/"
              className="flex items-center gap-2.5 font-bold text-lg tracking-tight text-white hover:text-amber-300"
            >
              <span className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </span>
              <span>AccessLayer</span>
            </Link>
            <nav aria-label="Primary Navigation" className="flex items-center gap-5 text-sm font-medium">
              <Link href="/" className="text-slate-100 hover:text-amber-300">
                Scanner
              </Link>
              <Link href="/history" className="text-slate-100 hover:text-amber-300">
                Scan History
              </Link>
              <a
                href={
                  process.env.NEXT_PUBLIC_DEMO_SITE_URL ||
                  (process.env.NODE_ENV === 'production'
                    ? 'https://demositte.vercel.app'
                    : 'http://localhost:4000')
                }
                target="_blank"
                rel="noreferrer"
                className="text-amber-300 hover:text-amber-200 underline underline-offset-4"
              >
                Demo Portal
              </a>
            </nav>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
          {children}
        </main>
        <footer className="border-t border-slate-200 bg-white py-5 text-xs text-slate-600">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row justify-between gap-2">
            <span>AccessLayer — Runtime repair for users, permanent code patches for owners.</span>
            <span>Automated checks assist WCAG 2.2 AA &amp; RPwD Act 2016 readiness; manual review remains essential.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
