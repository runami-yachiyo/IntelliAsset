import { type Facts } from '../api';
import { useLanguage } from '../providers';
import { ErrorNotice, Loading, PageTitle, Panel, useLoad, useMoney } from '../ui';
export default function Assistant() {
  const facts = useLoad<Facts>('/ai/insights'),
    { t } = useLanguage(),
    money = useMoney(),
    f = facts.data;
  return (
    <>
      <PageTitle title="IntelliAsset Assistant" description="Find a little clarity." />
      <Panel className="max-w-4xl">
        <div className="note">
          <strong>{t('Online AI is paused.')}</strong>
          <p className="mt-2 text-sm">
            {t('Collection facts are available locally. No data is sent to an AI provider.')}
          </p>
        </div>
        <div className="my-5 flex flex-wrap gap-2">
          {['AI Chat', 'AI Analysis', 'AI Recommendations', 'AI Security Review'].map((s) => (
            <button key={s} className="btn" disabled title={t('Online AI is paused.')}>
              {t(s)}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">{t('Collection facts')}</h2>
          <button className="btn" disabled={facts.loading} onClick={facts.reload}>
            {t('Refresh')}
          </button>
        </div>
        <ErrorNotice message={facts.error} />
        {facts.loading ? (
          <Loading />
        ) : (
          f && (
            <dl className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ['Total items', f.total_items],
                ['Collection value', money(f.total_value)],
                ['Needs attention', f.attention_items],
                ['Expiring in 30 days', f.warranty.expiring],
                ['Expired warranties', f.warranty.expired],
                ['Overdue service', f.maintenance.overdue],
                ['Service due soon', f.maintenance.due_soon],
                ['Maintenance costs', money(f.maintenance.total_cost)],
                ['Failed logins in 7 days', f.security.failed_logins],
              ].map(([name, value]) => (
                <div key={String(name)} className="rounded-lg border border-slate-100 p-4">
                  <dt className="text-xs text-slate-500">{t(String(name))}</dt>
                  <dd className="stat mt-3 text-2xl">{value}</dd>
                </div>
              ))}
            </dl>
          )
        )}
      </Panel>
    </>
  );
}
