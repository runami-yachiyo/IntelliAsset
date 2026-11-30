import { Link } from 'react-router-dom';
import { type Facts, type Item, type Reminder } from '../api';
import { useLanguage } from '../providers';
import { Badge, ErrorNotice, Loading, Panel, day, useLoad, useMoney } from '../ui';
export default function Overview() {
  const facts = useLoad<Facts>('/dashboard/insights'),
    items = useLoad<Item[]>('/items'),
    reminders = useLoad<Reminder[]>('/dashboard/reminders'),
    { t } = useLanguage(),
    money = useMoney(),
    f = facts.data;
  return (
    <>
      <section className="hero mb-7 grid items-center gap-7 rounded-xl border border-[#d1e1f1] bg-[#e7f1fc] p-7 sm:grid-cols-[1fr_220px] sm:p-9">
        <div>
          <p className="eyebrow">THE EVERYDAY OVERVIEW</p>
          <h1 className="font-serif text-4xl leading-tight tracking-tight sm:text-5xl">
            A little order.
            <br />
            <em className="text-[#347bb8]">A lot of clarity.</em>
          </h1>
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-slate-500">
            {t('Keep track of what you own, where it lives, and what needs a little care.')}
          </p>
          <p className="eyebrow mt-6 mb-0">GOOD THINGS DESERVE A GOOD HOME.</p>
        </div>
        <svg
          className="hidden w-full sm:block"
          viewBox="0 0 240 180"
          fill="none"
          aria-hidden="true"
        >
          <path d="M9 165h224" stroke="#a3bfda" />
          <rect x="22" y="63" width="55" height="99" rx="7" fill="#d8e9fa" stroke="#95b7d8" />
          <rect x="29" y="69" width="41" height="76" rx="2" fill="#f3f8fe" />
          <path
            d="M48 129V92m0 22c-19-2-22-13-20-22 13 1 21 8 20 22zm1-12c1-14 11-22 23-23-1 16-11 23-23 23z"
            fill="#a9ccef"
          />
          <path d="M93 115l35-14 33 15-34 14z" fill="#eaf3fc" stroke="#91b4d5" />
          <path d="M93 115v47h68v-46l-34 14zm34 15v32" fill="#c9def4" stroke="#91b4d5" />
          <path d="M171 22h19l22 52h-65z" fill="#e2effb" stroke="#8fb2d5" />
          <path d="M181 75v86m-17 0h33" stroke="#91b4d5" />
          <path d="M203 136h20l-3 26h-13z" fill="#bdd5ed" />
          <path
            d="M213 139v-26m0 11c-14-3-18-14-17-22 13 2 19 11 17 22zm0-11c0-13 8-20 20-22-1 13-8 21-20 22z"
            fill="#8cb6dd"
          />
        </svg>
      </section>
      <ErrorNotice message={facts.error || items.error || reminders.error} />
      {facts.loading ? (
        <Loading />
      ) : (
        f && (
          <>
            <div className="stats-row mb-7 grid grid-cols-2 overflow-hidden rounded-xl border border-slate-200 bg-white md:grid-cols-4">
              {[
                ['Total items', f.total_items],
                ['Collection value', money(f.total_value)],
                ['Categories', f.categories],
                ['Needs attention', f.attention_items],
              ].map(([label, value]) => (
                <div
                  key={String(label)}
                  className="metric border-r border-b border-slate-100 p-5 last:border-r-0"
                >
                  <p className="text-xs text-slate-500">{t(String(label))}</p>
                  <p className="stat mt-4 text-3xl">{value}</p>
                </div>
              ))}
            </div>
            <div className="dashboard-columns grid gap-6 xl:grid-cols-[1.6fr_1fr]">
              <Panel>
                <div className="mb-5 flex items-center justify-between">
                  <h2 className="text-lg font-semibold">{t('Recently added')}</h2>
                  <Link className="text-xs text-slate-500" to="/inventory">
                    {t('View all')} →
                  </Link>
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        {['Item', 'Location', 'Current value', 'Status'].map((s) => (
                          <th key={s}>{t(s)}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {items.data?.slice(0, 5).map((i) => (
                        <tr key={i.item_id}>
                          <td>
                            <Link className="font-semibold" to={'/items/' + i.item_id}>
                              {i.name}
                            </Link>
                            <small className="block text-slate-500">{t(i.category_name)}</small>
                          </td>
                          <td>{i.location_name || t('Not assigned')}</td>
                          <td className="whitespace-nowrap">{money(i.current_value)}</td>
                          <td>
                            <Badge status={i.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!items.data?.length && (
                    <Link className="mt-6 inline-block text-sm underline" to="/inventory">
                      {t('Add your first item')}
                    </Link>
                  )}
                </div>
              </Panel>
              <Panel>
                <h2 className="mb-4 text-lg font-semibold">{t('By category')}</h2>
                {Object.entries(
                  (items.data || []).reduce<Record<string, number>>((a, i) => {
                    a[i.category_name] = (a[i.category_name] || 0) + 1;
                    return a;
                  }, {}),
                ).map(([name, count]) => (
                  <Link
                    key={name}
                    to={'/inventory?category=' + encodeURIComponent(name)}
                    className="mb-5 block"
                  >
                    <div className="mb-2 flex justify-between text-sm">
                      <span>{t(name)}</span>
                      <span className="text-slate-500">{count}</span>
                    </div>
                    <div className="h-1 rounded bg-slate-100">
                      <div
                        className="category-fill h-1 rounded bg-[#4c91ce]"
                        style={{ width: (count / Math.max(1, f.total_items)) * 100 + '%' }}
                      />
                    </div>
                  </Link>
                ))}
              </Panel>
            </div>
            <Panel className="mt-6">
              <h2 className="text-lg font-semibold">{t('Care overview')}</h2>
              <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-5">
                {[
                  ['Expiring in 30 days', f.warranty.expiring, '/warranty?status=Expiring'],
                  ['Expired warranties', f.warranty.expired, '/warranty?status=Expired'],
                  ['Overdue service', f.maintenance.overdue, '/maintenance?status=Overdue'],
                  ['Service due soon', f.maintenance.due_soon, '/maintenance?status=Due%20soon'],
                  ['Maintenance costs', money(f.maintenance.total_cost), '/maintenance'],
                ].map(([label, value, url]) => (
                  <Link
                    key={String(label)}
                    className="rounded-lg border border-slate-100 p-3 hover:bg-slate-50"
                    to={String(url)}
                  >
                    <p className="text-xs text-slate-500">{t(String(label))}</p>
                    <p className="stat mt-3 text-2xl">{value}</p>
                  </Link>
                ))}
              </div>
              <div className="mt-5">
                {reminders.data?.map((r) => (
                  <Link
                    key={r.kind + r.id}
                    to={
                      '/' +
                      (r.kind === 'warranty' ? 'warranty' : 'maintenance') +
                      '?item=' +
                      r.item_id
                    }
                    className="flex flex-wrap justify-between gap-2 border-t border-slate-100 py-3 text-sm"
                  >
                    <span>
                      {r.name} · {t(r.kind === 'warranty' ? 'Warranty' : 'Maintenance')}
                    </span>
                    <span className="text-slate-500">{day(r.due_date)}</span>
                  </Link>
                ))}
              </div>
            </Panel>
          </>
        )
      )}
    </>
  );
}
