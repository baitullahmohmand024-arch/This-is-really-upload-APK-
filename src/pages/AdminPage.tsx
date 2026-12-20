import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AdminOverview, AppRecord, AuthStatus } from '../types';
import {
  deleteAppRecord,
  fetchAdminOverview,
  fetchAuthStatus,
  formatBytes,
  formatDate,
  formatDateTime,
  getAppShareUrl,
  loginAdmin,
  logoutAdmin,
  setupInitialAdmin,
} from '../lib/api';
import { AppIcon } from '../components/AppIcon';
import { AdminAppForm } from '../components/AdminAppForm';
import { AdminReplaceModal } from '../components/AdminReplaceModal';

interface AdminPageProps {
  onNavigate: (path: string) => void;
  onCatalogChanged: () => void;
}

type AdminTab = 'apps' | 'upload' | 'history';

export function AdminPage({ onNavigate, onCatalogChanged }: AdminPageProps) {
  const [auth, setAuth] = useState<AuthStatus | null>(null);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');

  const [tab, setTab] = useState<AdminTab>('apps');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [editingApp, setEditingApp] = useState<AppRecord | null>(null);
  const [replacingApp, setReplacingApp] = useState<AppRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setActionError('');
    try {
      const status = await fetchAuthStatus();
      setAuth(status);
      if (status.authenticated) {
        const data = await fetchAdminOverview();
        setOverview(data);
      } else {
        setOverview(null);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to reach server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const showSuccess = (message: string) => {
    setActionError('');
    setNotice(message);
    window.setTimeout(() => {
      setNotice((prev) => (prev === message ? '' : prev));
    }, 5000);
  };

  const handleAuthSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setAuthError('');
    if (!auth) return;

    if (auth.setupRequired) {
      if (password.length < 8) {
        setAuthError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Passwords do not match.');
        return;
      }
      setAuthSubmitting(true);
      try {
        await setupInitialAdmin(password);
        setPassword('');
        setConfirmPassword('');
        await loadDashboard();
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Setup failed.');
      } finally {
        setAuthSubmitting(false);
      }
      return;
    }

    setAuthSubmitting(true);
    try {
      await loginAdmin(password);
      setPassword('');
      await loadDashboard();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid password.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await logoutAdmin();
    setOverview(null);
    setEditingApp(null);
    setReplacingApp(null);
    await loadDashboard();
  };

  const handleCopyShareLink = async (app: AppRecord) => {
    try {
      await navigator.clipboard.writeText(getAppShareUrl(app.slug));
      setCopiedId(app.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === app.id ? null : prev)), 1800);
    } catch {
      // Clipboard unavailable.
    }
  };

  const handleDelete = async (app: AppRecord) => {
    setDeletingId(app.id);
    setActionError('');
    try {
      await deleteAppRecord(app.id);
      setConfirmDeleteId(null);
      await loadDashboard();
      onCatalogChanged();
      showSuccess(`${app.name} was deleted.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete app.');
    } finally {
      setDeletingId(null);
    }
  };

  if (loading && !auth) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md items-center justify-center px-5">
        <div className="glass-panel w-full rounded-3xl p-8 text-center">
          <div className="mx-auto h-12 w-12 animate-pulse rounded-2xl bg-[#0D1930]/10 dark:bg-white/10" />
          <div className="mx-auto mt-4 h-5 w-44 animate-pulse rounded bg-[#0D1930]/10 dark:bg-white/10" />
        </div>
      </div>
    );
  }

  // Unauthenticated: Initial setup claim (only when env unset locally) OR Login
  if (!auth?.authenticated) {
    const setupMode = Boolean(auth?.setupRequired);
    return (
      <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-md flex-col justify-center px-5 py-12">
        <div className="glass-panel rounded-3xl p-7 sm:p-9">
          <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#D9AF52]/15 text-[#936D1D] dark:text-[#E7C878]">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>

          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0D1930] dark:text-white">
            {setupMode ? 'Set Admin Password' : 'Administrator Sign In'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#4B5565] dark:text-slate-300">
            {setupMode
              ? 'Create the administrator password for BM Apps. This one-time setup locks immediately once saved. In production on Vercel, set ADMIN_PASSWORD in Environment Variables.'
              : 'Enter the BM Apps administrator password to upload, edit, replace, or delete Android applications.'}
          </p>

          {!setupMode && auth && !auth.envPasswordConfigured && auth.blobConfigured && (
            <div className="mt-4 rounded-xl border border-[#D9AF52]/40 bg-[#D9AF52]/10 px-4 py-3 text-xs leading-relaxed text-[#6E5010] dark:text-[#F0D796]">
              ADMIN_PASSWORD is not configured in Vercel Environment Variables yet. Add it in your Vercel project settings and redeploy.
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
            >
              {authError}
            </div>
          )}

          <form onSubmit={(event) => void handleAuthSubmit(event)} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-password" className="mb-1.5 block text-xs font-medium text-[#4B5565] dark:text-slate-300">
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={setupMode ? 'new-password' : 'current-password'}
                  required
                  placeholder={setupMode ? 'Minimum 8 characters' : 'Enter admin password'}
                  className="h-12 w-full rounded-xl border border-[#0D1930]/15 bg-white pr-11 pl-4 text-sm text-[#0D1930] focus:border-[#936D1D] focus:outline-none dark:border-white/15 dark:bg-[#071022]/75 dark:text-white dark:focus:border-[#D9AF52]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[#525E70] hover:text-[#0D1930] dark:text-slate-400 dark:hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            {setupMode && (
              <div>
                <label htmlFor="admin-password-confirm" className="mb-1.5 block text-xs font-medium text-[#4B5565] dark:text-slate-300">
                  Confirm password
                </label>
                <input
                  id="admin-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  required
                  placeholder="Re-enter password"
                  className="h-12 w-full rounded-xl border border-[#0D1930]/15 bg-white px-4 text-sm text-[#0D1930] focus:border-[#936D1D] focus:outline-none dark:border-white/15 dark:bg-[#071022]/75 dark:text-white dark:focus:border-[#D9AF52]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="gold-btn flex h-12 w-full cursor-pointer items-center justify-center rounded-xl text-sm font-bold transition-all disabled:cursor-not-allowed disabled:opacity-60"
            >
              {authSubmitting
                ? 'Please wait...'
                : setupMode
                  ? 'Save Password & Enter Dashboard'
                  : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const storageBackend = overview?.storageBackend || auth.storageBackend;
  const apps = overview?.apps || [];
  const history = overview?.history || [];

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-6 lg:py-12">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#936D1D] dark:text-[#E7C878]">BM Apps Control Center</p>
          <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-[#0D1930] dark:text-white">
            Admin Dashboard
          </h1>
          <p className="mt-1 text-sm text-[#4B5565] dark:text-slate-300">
            Storage:{' '}
            <span className="font-medium text-[#0D1930] dark:text-white">
              {storageBackend === 'vercel-blob'
                ? 'Vercel Blob (Public Store + JSON Manifest)'
                : 'Persistent Server Disk (connect BLOB_READ_WRITE_TOKEN for Vercel Blob)'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setEditingApp(null);
              setTab('upload');
            }}
            className="gold-btn inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Upload APK</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#0D1930]/15 bg-white px-4 text-sm font-medium text-[#0D1930] transition-colors hover:bg-[#0D1930]/5 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      {/* Overview stats */}
      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-[#525E70] dark:text-slate-400">Total applications</p>
          <p className="font-display mt-2 text-3xl font-bold text-[#0D1930] tabular-nums dark:text-white">
            {overview?.totalApps ?? 0}
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-[#525E70] dark:text-slate-400">Total downloads</p>
          <p className="font-display mt-2 text-3xl font-bold text-[#936D1D] tabular-nums dark:text-[#E7C878]">
            {overview?.totalDownloads ?? 0}
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-[#525E70] dark:text-slate-400">Featured apps</p>
          <p className="font-display mt-2 text-3xl font-bold text-[#0D1930] tabular-nums dark:text-white">
            {overview?.featuredApps ?? 0}
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-[#525E70] dark:text-slate-400">History events</p>
          <p className="font-display mt-2 text-3xl font-bold text-[#0D1930] tabular-nums dark:text-white">
            {history.length}
          </p>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="mt-6 rounded-xl border border-[#D9AF52]/40 bg-[#D9AF52]/12 px-4 py-3 text-sm font-medium text-[#5E4309] dark:text-[#F6E2A6]"
        >
          {notice}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
        >
          {actionError}
        </div>
      )}

      {/* Segmented tabs */}
      <div className="mt-8 inline-flex rounded-xl border border-[#0D1930]/10 bg-white p-1 dark:border-white/10 dark:bg-[#0D1930]">
        {(['apps', 'upload', 'history'] as const).map((key) => {
          const labels: Record<AdminTab, string> = {
            apps: 'Applications',
            upload: editingApp ? 'Edit App' : 'Upload New APK',
            history: 'Activity History',
          };
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                if (key !== 'upload') setEditingApp(null);
                setTab(key);
              }}
              className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#0D1930] text-white dark:bg-[#D9AF52] dark:text-[#071022]'
                  : 'text-[#4B5565] hover:text-[#0D1930] dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {labels[key]}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="mt-6">
        {tab === 'upload' ? (
          <div className="glass-panel rounded-3xl p-6 sm:p-8">
            <h2 className="font-display mb-6 text-2xl font-bold text-[#0D1930] dark:text-white">
              {editingApp ? `Edit ${editingApp.name}` : 'Upload New Android APK'}
            </h2>
            <AdminAppForm
              key={editingApp?.id || 'create'}
              mode={editingApp ? 'edit' : 'create'}
              initialApp={editingApp || undefined}
              storageBackend={storageBackend}
              onCancel={
                editingApp
                  ? () => {
                      setEditingApp(null);
                      setTab('apps');
                    }
                  : undefined
              }
              onSuccess={async (_saved, message) => {
                setEditingApp(null);
                setTab('apps');
                await loadDashboard();
                onCatalogChanged();
                showSuccess(message);
              }}
            />
          </div>
        ) : tab === 'history' ? (
          <div className="glass-panel overflow-hidden rounded-3xl">
            {history.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-[#4B5565] dark:text-slate-300">
                No upload or update events recorded yet.
              </div>
            ) : (
              <ul className="divide-y divide-[#0D1930]/10 dark:divide-white/10">
                {history.map((event) => (
                  <li
                    key={event.id}
                    className="flex flex-col gap-1 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0D1930] dark:text-white">
                        {event.appName}{' '}
                        <span className="font-normal text-[#525E70] dark:text-slate-400">
                          · {event.action} · v{event.version}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-[#4B5565] dark:text-slate-300">{event.note}</p>
                    </div>
                    <time className="font-mono text-xs text-[#525E70] tabular-nums dark:text-slate-400 shrink-0">
                      {formatDateTime(event.timestamp)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="glass-panel overflow-hidden rounded-3xl">
            {apps.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <h2 className="font-display text-xl font-semibold text-[#0D1930] dark:text-white">
                  No applications uploaded yet
                </h2>
                <p className="mt-2 text-sm text-[#4B5565] dark:text-slate-300">
                  Upload your first APK to automatically create its public download page.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('upload')}
                  className="gold-btn mt-6 inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl px-5 text-sm font-semibold"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Upload First APK</span>
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#0D1930]/10 dark:divide-white/10">
                {apps.map((app) => (
                  <li
                    key={app.id}
                    className="flex flex-col gap-4 px-5 py-5 lg:flex-row lg:items-center lg:justify-between lg:px-6"
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      <AppIcon src={app.iconUrl} alt={`${app.name} icon`} size="sm" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display truncate text-base font-semibold text-[#0D1930] dark:text-white">
                            {app.name}
                          </h3>
                          {app.featured && (
                            <span className="text-xs font-medium text-[#936D1D] dark:text-[#E7C878]">
                              Featured
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#525E70] dark:text-slate-400">
                          <span className="font-mono">/apps/{app.slug}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">v{app.version}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatBytes(app.fileSize)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{app.downloads} downloads</span>
                          <span aria-hidden="true">·</span>
                          <span>Updated {formatDate(app.updatedAt)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyShareLink(app)}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0D1930]/12 bg-white px-3 text-xs font-semibold text-[#0D1930] hover:border-[#936D1D]/45 dark:border-white/12 dark:bg-white/5 dark:text-white dark:hover:border-[#D9AF52]/45 whitespace-nowrap"
                      >
                        {copiedId === app.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#936D1D] dark:text-[#E7C878]" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copy link</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onNavigate(`/apps/${encodeURIComponent(app.slug)}`)}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0D1930]/12 bg-white px-3 text-xs font-semibold text-[#0D1930] hover:border-[#936D1D]/45 dark:border-white/12 dark:bg-white/5 dark:text-white dark:hover:border-[#D9AF52]/45 whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingApp(app);
                          setTab('upload');
                        }}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0D1930]/12 bg-white px-3 text-xs font-semibold text-[#0D1930] hover:border-[#936D1D]/45 dark:border-white/12 dark:bg-white/5 dark:text-white dark:hover:border-[#D9AF52]/45 whitespace-nowrap"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setReplacingApp(app)}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0D1930]/12 bg-white px-3 text-xs font-semibold text-[#0D1930] hover:border-[#936D1D]/45 dark:border-white/12 dark:bg-white/5 dark:text-white dark:hover:border-[#D9AF52]/45 whitespace-nowrap"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Replace APK</span>
                      </button>

                      {confirmDeleteId === app.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDelete(app)}
                            disabled={deletingId === app.id}
                            className="inline-flex h-9 cursor-pointer items-center rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            {deletingId === app.id ? 'Deleting...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-[#0D1930]/12 px-2.5 text-xs font-medium text-[#4B5565] dark:border-white/15 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(app.id)}
                          aria-label={`Delete ${app.name}`}
                          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#0D1930]/12 bg-white text-[#525E70] hover:border-red-500/40 hover:text-red-600 dark:border-white/12 dark:bg-white/5 dark:text-slate-300 dark:hover:border-red-400/50 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <AdminReplaceModal
        app={replacingApp}
        storageBackend={storageBackend}
        onClose={() => setReplacingApp(null)}
        onReplaced={async (_updated, message) => {
          setReplacingApp(null);
          await loadDashboard();
          onCatalogChanged();
          showSuccess(message);
        }}
      />
    </div>
  );
}
