import { useEffect, useState } from 'react';
import { api, errorText, type Audit, type Envelope } from '../api';
import { useAuth, useLanguage } from '../providers';
import { Badge, ErrorNotice, Loading, PageTitle, Panel } from '../ui';
import { MotionControls } from '../motion';
export default function Security() {
  const { user } = useAuth(),
    { t, lang } = useLanguage(),
    [page, setPage] = useState(1),
    [version, setVersion] = useState(0),
    [rows, setRows] = useState<Audit[]>([]),
    [total, setTotal] = useState(0),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    const c = new AbortController();
    setLoading(true);
    setError('');
    void api
      .get<Envelope<Audit[]>>('/audit?page=' + page, { signal: c.signal })
      .then((r) => {
        setRows(r.data.data);
        setTotal(r.data.total || 0);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(errorText(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [page, version]);
  return (
    <>
      <PageTitle title="Workspace settings" description="Your account and recent activity." />
      <MotionControls />
      <Panel>
        <h2 className="text-xl font-semibold">{user?.full_name}</h2>
        <p className="mt-2 text-sm text-slate-500">{user?.email}</p>
        <p className="mt-5 text-sm text-slate-500">
          {t('Your current session is revoked on the server when you sign out.')}
        </p>
      </Panel>
      <Panel className="mt-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-semibold">{t('Activity history')}</h2>
          <button className="btn" disabled={loading} onClick={() => setVersion((v) => v + 1)}>
            {t('Refresh')}
          </button>
        </div>
        <ErrorNotice message={error} />
        {loading ? (
          <Loading />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {['Date', 'Action', 'Record', 'Result'].map((s) => (
                    <th key={s}>{t(s)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.log_id}>
                    <td className="whitespace-nowrap">
                      {new Date(r.created_at).toLocaleString(lang === 'th' ? 'th-TH' : 'en-GB')}
                    </td>
                    <td>
                      {t(r.action)}
                      <small className="block text-slate-500">{r.entity_type}</small>
                    </td>
                    <td>{r.record_name || '—'}</td>
                    <td>
                      <Badge status={r.result} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <p className="py-8 text-slate-500">{t('No activity yet.')}</p>}
          </div>
        )}
        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            className="btn"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => p - 1)}
          >
            {t('Previous')}
          </button>
          <p className="text-xs text-slate-500">
            {page} / {Math.max(1, Math.ceil(total / 30))}
          </p>
          <button
            className="btn"
            disabled={page * 30 >= total || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            {t('Next')}
          </button>
        </div>
      </Panel>
    </>
  );
}
