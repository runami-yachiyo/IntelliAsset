import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { type Reminder } from './api';
import { MusicControls, useAuth, useLanguage } from './providers';
import { ErrorNotice, Loading, day, useLoad } from './ui';
import AuthPage from './pages/AuthPage';
import { Inventory, ItemDetail } from './pages/Inventory';
import Overview from './pages/Overview';
import Care from './pages/Care';
import Collections from './pages/Collections';
import Security from './pages/Security';
import Assistant from './pages/Assistant';
function Protected() {
  const auth = useAuth();
  if (!auth.ready)
    return (
      <main className="p-10">
        <Loading />
      </main>
    );
  return auth.user ? <Layout /> : <Navigate to="/login" replace />;
}
function Layout() {
  const { user, logout } = useAuth(),
    { t, lang, toggle } = useLanguage(),
    location = useLocation(),
    [menu, setMenu] = useState(false),
    [alerts, setAlerts] = useState(false),
    [error, setError] = useState(''),
    [signingOut, setSigningOut] = useState(false),
    reminders = useLoad<Reminder[]>('/dashboard/reminders');
  useEffect(() => {
    setMenu(false);
    setAlerts(false);
  }, [location.pathname]);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(false);
        setAlerts(false);
      }
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, []);
  const links = [
    ['dashboard', 'Overview', '▦'],
    ['inventory', 'Inventory', '◇'],
    ['categories', 'Categories', '▤'],
    ['locations', 'Locations', '⌖'],
    ['warranty', 'Warranty', '♧'],
    ['maintenance', 'Maintenance', '⚒'],
    ['ai-assistant', 'Assistant', '☷'],
    ['security', 'Settings', '⚙'],
  ];
  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-out is unavailable. Please try again.');
    } finally {
      setSigningOut(false);
    }
  };
  return (
    <div className="min-h-screen">
      {menu && (
        <button
          className="fixed inset-0 z-30 bg-black/25 md:hidden"
          aria-label={t('Close menu')}
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={'sidebar ' + (menu ? 'is-open' : '')}>
        <Link to="/dashboard" className="brand">
          ◇ IntelliAsset
        </Link>
        <p className="eyebrow mt-3 pl-8">
          PERSONAL
          <br />
          WORKSPACE
        </p>
        <nav className="mt-9 flex flex-col gap-1" aria-label={t('Main navigation')}>
          {links.map(([url, label, icon], i) => (
            <div key={url}>
              {[0, 4, 6].includes(i) && (
                <p className="eyebrow mt-6 mb-3 px-3">
                  {t(i === 0 ? 'Workspace' : i === 4 ? 'Care & upkeep' : 'More')}
                </p>
              )}
              <NavLink
                to={'/' + url}
                className={({ isActive }) => 'nav-link ' + (isActive ? 'active' : '')}
              >
                <span aria-hidden="true" className="w-5 text-lg text-[#4f7eaa]">
                  {icon}
                </span>
                {t(label)}
              </NavLink>
            </div>
          ))}
        </nav>
        <div className="mt-auto border-t border-slate-200 pt-5 text-xs leading-relaxed text-slate-500">
          {t('Less searching. More room for everyday life.')}
          <p className="mt-3 text-[10px]">YOUR THINGS, WELL KEPT.</p>
        </div>
      </aside>
      <div className="md:ml-[228px]">
        <header className="topbar">
          <div className="flex items-center gap-3">
            <button
              className="icon-button md:hidden"
              onClick={() => setMenu((v) => !v)}
              aria-label={t('Open menu')}
              aria-expanded={menu}
            >
              ☰
            </button>
            <p className="hidden text-xs text-slate-500 md:block">
              {t('My workspace')} <span className="px-3">›</span>{' '}
              {t(links.find((l) => location.pathname === '/' + l[0])?.[1] || 'Item details')}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button className="btn btn-small" onClick={toggle}>
              {lang === 'th' ? 'EN' : 'ไทย'}
            </button>
            <span className="hidden text-xs text-slate-500 xl:block">
              {new Date().toLocaleDateString(lang === 'th' ? 'th-TH' : 'en-GB', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </span>
            <MusicControls />
            <div className="relative">
              <button
                aria-label={t('Collection reminders')}
                aria-expanded={alerts}
                className="icon-button relative"
                onClick={() => {
                  setAlerts((v) => !v);
                  reminders.reload();
                }}
              >
                ♧
                {!!reminders.data?.length && (
                  <span className="absolute right-0 top-0 h-2 w-2 rounded-full bg-amber-500" />
                )}
              </button>
              {alerts && (
                <section className="notification-panel">
                  <h2 className="mb-3 font-semibold">{t('Collection reminders')}</h2>
                  <ErrorNotice message={reminders.error} />
                  {reminders.data?.length ? (
                    reminders.data.map((r) => (
                      <Link
                        key={r.kind + r.id}
                        to={
                          '/' +
                          (r.kind === 'warranty' ? 'warranty' : 'maintenance') +
                          '?item=' +
                          r.item_id
                        }
                        className="block border-t border-slate-100 py-3 text-sm"
                      >
                        {r.name}
                        <small className="mt-1 block text-slate-500">
                          {t(r.kind === 'warranty' ? 'Warranty' : 'Maintenance')} ·{' '}
                          {day(r.due_date)}
                        </small>
                      </Link>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500">{t('No upcoming reminders.')}</p>
                  )}
                </section>
              )}
            </div>
            <details className="relative">
              <summary
                aria-label={t('Account menu')}
                className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-full bg-[#2563a6] text-xs text-white"
              >
                {user?.full_name.slice(0, 2).toUpperCase()}
              </summary>
              <div className="absolute right-0 z-30 mt-3 w-56 rounded-lg border border-slate-200 bg-white p-4 shadow-lg">
                <p className="break-words text-sm font-semibold">{user?.full_name}</p>
                <p className="mt-1 break-all text-xs text-slate-500">{user?.email}</p>
                <button
                  disabled={signingOut}
                  className="btn mt-4 w-full"
                  onClick={() => void signOut()}
                >
                  {t(signingOut ? 'Signing out…' : 'Sign out')}
                </button>
              </div>
            </details>
          </div>
        </header>
        <main className="mx-auto max-w-[1600px] px-4 py-7 sm:px-7 lg:px-10">
          <ErrorNotice message={error} />
          <div key={location.pathname} className="page-enter">
            <Outlet />
          </div>
          <footer className="mt-12 flex flex-wrap justify-between gap-3 border-t border-slate-200 pt-5 text-xs text-slate-400">
            <span>IntelliAsset · {t('A place for everything.')}</span>
            <span>{t('Made for everyday keeping.')}</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
export default function App() {
  return (
    <Routes>
      <Route path="login" element={<AuthPage />} />
      <Route path="register" element={<AuthPage register />} />
      <Route element={<Protected />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<Overview />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="items/:id" element={<ItemDetail />} />
        <Route path="item-detail" element={<ItemDetail />} />
        <Route path="categories" element={<Collections key="categories" />} />
        <Route path="locations" element={<Collections key="locations" locations />} />
        <Route path="warranty" element={<Care key="warranty" warranty />} />
        <Route path="maintenance" element={<Care key="maintenance" warranty={false} />} />
        <Route path="security" element={<Security />} />
        <Route path="ai-assistant" element={<Assistant />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
