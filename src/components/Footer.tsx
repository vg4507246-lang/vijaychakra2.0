import { Moon, Sun } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { useAuth } from '../context/AuthContext';
import type { AppRoute } from './Navbar';

export function Footer({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { theme, toggleTheme, user } = useWorkspace();
  const { authUser } = useAuth();
  const isSignedIn = Boolean(user || authUser);

  return (
    <footer className="border-t border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#050608]">
      <div className="max-w-[1280px] mx-auto px-6 py-12">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 pb-10 border-b border-zinc-200 dark:border-white/[0.08]">
          <div className="col-span-2 md:col-span-1 space-y-3">
            <button
              type="button"
              onClick={() => navigate({ page: 'landing' })}
              className="text-lg font-bold font-display text-zinc-950 dark:text-white cursor-pointer"
            >
              VijayChakra
            </button>
            <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400 max-w-xs">
              One Platform. Every Tool. Browser-native utilities, server-backed AI tools, and workspace billing under one roof.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-200">Platform</div>
            <ul className="space-y-2 text-xs text-zinc-500 dark:text-zinc-400">
              <li><button type="button" onClick={() => navigate({ page: 'tools' })} className="hover:text-zinc-950 dark:hover:text-white cursor-pointer">Explore Tools</button></li>
              <li><button type="button" onClick={() => navigate({ page: 'dashboard' })} className="hover:text-zinc-950 dark:hover:text-white cursor-pointer">User Dashboard</button></li>
              <li><button type="button" onClick={() => navigate({ page: 'assistant' })} className="hover:text-zinc-950 dark:hover:text-white cursor-pointer">AI Assistant</button></li>
              <li><button type="button" onClick={() => navigate({ page: 'pricing' })} className="hover:text-zinc-950 dark:hover:text-white cursor-pointer">Pricing &amp; Plans</button></li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-200">Account &amp; Support</div>
            <ul className="space-y-2 text-xs text-zinc-500 dark:text-zinc-400">
              <li><button type="button" onClick={() => navigate({ page: 'help' })} className="hover:text-zinc-950 dark:hover:text-white cursor-pointer">Help Center</button></li>
              <li><button type="button" onClick={() => navigate({ page: 'accountSecurity' })} className="hover:text-zinc-950 dark:hover:text-white cursor-pointer">Security &amp; 2FA</button></li>
              <li><button type="button" onClick={() => navigate({ page: 'dashboard', tab: 'billing' })} className="hover:text-zinc-950 dark:hover:text-white cursor-pointer">Billing &amp; Invoices</button></li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate(isSignedIn ? { page: 'logout' } : { page: 'login' })}
                  className="hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                >
                  {isSignedIn ? 'Sign out' : 'Sign in'}
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-200">Legal</div>
            <ul className="space-y-2 text-xs text-zinc-500 dark:text-zinc-400">
              <li><button type="button" onClick={() => navigate({ page: 'legal', doc: 'terms' })} className="hover:text-zinc-950 dark:hover:text-white cursor-pointer">Terms of Service</button></li>
              <li><button type="button" onClick={() => navigate({ page: 'legal', doc: 'privacy' })} className="hover:text-zinc-950 dark:hover:text-white cursor-pointer">Privacy Policy</button></li>
              <li><button type="button" onClick={() => navigate({ page: 'legal', doc: 'cookies' })} className="hover:text-zinc-950 dark:hover:text-white cursor-pointer">Cookie Policy</button></li>
              <li><button type="button" onClick={() => navigate({ page: 'legal', doc: 'acceptable-use' })} className="hover:text-zinc-950 dark:hover:text-white cursor-pointer">Acceptable Use</button></li>
              <li><button type="button" onClick={() => navigate({ page: 'legal', doc: 'ai-limitations' })} className="hover:text-zinc-950 dark:hover:text-white cursor-pointer">AI Limitations</button></li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-600 dark:text-zinc-400">
          <span>© 2026 VijayChakra Universal Tools. Built for individuals, developers, and teams.</span>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 min-h-[38px] px-3.5 py-1.5 rounded-lg border border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          </button>
        </div>
      </div>
    </footer>
  );
}
