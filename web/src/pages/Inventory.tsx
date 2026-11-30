import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { api, type Item, type Category, type Location } from '../api';
import { useLanguage } from '../providers';
import {
  Badge,
  ErrorNotice,
  Field,
  Loading,
  Modal,
  PageTitle,
  Panel,
  SaveButton,
  day,
  useLoad,
  useMoney,
  useSubmit,
} from '../ui';
import { itemSchema } from '../../../shared/schemas';
export function ItemForm({
  item,
  onClose,
  onSaved,
}: {
  item?: Item;
  onClose: () => void;
  onSaved: () => void;
}) {
  const categories = useLoad<Category[]>('/categories'),
    locations = useLoad<Location[]>('/locations'),
    f = useSubmit(),
    { t } = useLanguage();
  if (categories.loading || locations.loading)
    return (
      <Modal title={item ? 'Edit item' : 'Add item'} onClose={onClose}>
        <Loading />
      </Modal>
    );
  return (
    <Modal
      title={item ? 'Edit item' : 'Add item'}
      onClose={() => {
        if (!f.busy) onClose();
      }}
    >
      <form
        onSubmit={(e) => 
          void f.submit(e, async (values) => {
            const b = itemSchema.parse(values);
            await api.request({
              url: '/items' + (item ? '/' + item.item_id : ''),
              method: item ? 'PUT' : 'POST',
              data: b,
            });
            onSaved();
          })
        }
      >
        <fieldset disabled={f.busy} className="grid gap-4 sm:grid-cols-2">
          <Field label="Item name" name="name" defaultValue={item?.name} required />
          <Field label="Brand" name="brand" defaultValue={item?.brand} />
          <Field label="Model" name="model" defaultValue={item?.model} />
          <Field label="Serial number" name="serial_number" defaultValue={item?.serial_number} />
          <Field label="Category" name="category_id" defaultValue={item?.category_id} required>
            <option value="">{t('Select category')}</option>
            {categories.data?.map((c) => (
              <option key={c.category_id} value={c.category_id}>
                {t(c.category_name)}
              </option>
            ))}
          </Field>
          <Field label="Location" name="location_id" defaultValue={item?.location_id}>
            <option value="">{t('Not assigned')}</option>
            {locations.data?.map((l) => (
              <option key={l.location_id} value={l.location_id}>
                {l.location_name}
              </option>
            ))}
          </Field>
          <Field
            label="Purchase price"
            name="purchase_price"
            type="number"
            defaultValue={item?.purchase_price ?? 0}
          />
          <Field
            label="Current value"
            name="current_value"
            type="number"
            defaultValue={item?.current_value ?? 0}
          />
          <Field
            label="Purchase date"
            name="purchase_date"
            type="date"
            defaultValue={day(item?.purchase_date)}
          />
          <Field label="Condition" name="condition" defaultValue={item?.condition || 'Good'}>
            {['New', 'Like New', 'Good', 'Fair', 'Poor'].map((s) => (
              <option key={s} value={s}>
                {t(s)}
              </option>
            ))}
          </Field>
          <Field label="Status" name="status" defaultValue={item?.status || 'Active'}>
            {['Active', 'Attention', 'Sold', 'Archived'].map((s) => (
              <option key={s} value={s}>
                {t(s)}
              </option>
            ))}
          </Field>
          <div className="sm:col-span-2">
            <Field
              label="Notes"
              name="description"
              type="textarea"
              defaultValue={item?.description}
            />
          </div>
          <div className="sm:col-span-2">
            <ErrorNotice message={f.error || categories.error || locations.error} />
            <SaveButton busy={f.busy} label={item ? 'Update item' : 'Save item'} />
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
export function Inventory() {
  const items = useLoad<Item[]>('/items'),
    categories = useLoad<Category[]>('/categories'),
    [params, setParams] = useSearchParams(),
    { t } = useLanguage(),
    money = useMoney();
  const [editing, setEditing] = useState<Item | null | undefined>(),
    [error, setError] = useState(''),
    [deleting, setDeleting] = useState<number>();
  const query = params.get('q') || '',
    category = params.get('category') || 'all',
    status = params.get('status') || 'all',
    location = params.get('location');
  const rows =
    items.data?.filter(
      (i) =>
        (!query ||
          [i.name, i.brand, i.model, i.category_name, i.location_name].some((v) =>
            v?.toLowerCase().includes(query.toLowerCase()),
          )) &&
        (category === 'all' ||
          String(i.category_id) === category ||
          i.category_name === category) &&
        (status === 'all' || i.status === status) &&
        (!location || String(i.location_id) === location),
    ) || [];
  const filter = (key: string, value: string) => {
    const p = new URLSearchParams(params);
    p.set(key, value);
    setParams(p, { replace: true });
  };
  const remove = async (item: Item) => {
    if (!confirm(t('Delete this item?') + ' ' + item.name)) return;
    setDeleting(item.item_id);
    try {
      await api.delete('/items/' + item.item_id);
      items.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete item');
    } finally {
      setDeleting(undefined);
    }
  };
  const exportCSV = () => {
    const cell = (v: unknown) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return '"' + s.replaceAll('"', '""') + '"';
    };
    const csv =
      '\ufeff' +
      [
        ['Item', 'Brand', 'Category', 'Location', 'Current value', 'Status'],
        ...rows.map((i) => [
          i.name,
          i.brand,
          i.category_name,
          i.location_name,
          i.current_value,
          i.status,
        ]),
      ]
        .map((r) => r.map(cell).join(','))
        .join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'intelliasset.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <>
      <PageTitle title="Inventory" description="Everything you own, thoughtfully kept.">
        <div className="flex gap-2">
          <button className="btn" onClick={exportCSV}>
            {t('Export CSV')}
          </button>
          <button className="btn btn-primary" onClick={() => setEditing(null)}>
            + {t('Add item')}
          </button>
        </div>
      </PageTitle>
      <ErrorNotice message={items.error || error} />
      <Panel>
        <div className="mb-5 flex flex-wrap gap-3">
          <label className="min-w-40 flex-1">
            <span className="sr-only">{t('Search items')}</span>
            <input
              className="input"
              placeholder={t('Search items')}
              value={query}
              onChange={(e) => filter('q', e.target.value)}
            />
          </label>
          <select
            aria-label={t('Category')}
            className="input w-auto"
            value={category}
            onChange={(e) => filter('category', e.target.value)}
          >
            <option value="all">{t('All categories')}</option>
            {categories.data?.map((c) => (
              <option key={c.category_id} value={c.category_id}>
                {t(c.category_name)}
              </option>
            ))}
          </select>
          <select
            aria-label={t('Status')}
            className="input w-auto"
            value={status}
            onChange={(e) => filter('status', e.target.value)}
          >
            {['all', 'Active', 'Attention', 'Sold', 'Archived'].map((s) => (
              <option key={s} value={s}>
                {t(s === 'all' ? 'All statuses' : s)}
              </option>
            ))}
          </select>
          {params.size > 0 && (
            <button className="btn" onClick={() => setParams({})}>
              {t('Clear filters')}
            </button>
          )}
        </div>
        {items.loading ? (
          <Loading />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {['Item', 'Category', 'Location', 'Current value', 'Status', 'Actions'].map(
                    (s) => (
                      <th key={s}>{t(s)}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => (
                  <tr key={i.item_id}>
                    <td>
                      <Link className="font-semibold" to={'/items/' + i.item_id}>
                        {i.name}
                      </Link>
                      <small className="block text-slate-500">
                        {[i.brand, i.model].filter(Boolean).join(' · ')}
                      </small>
                    </td>
                    <td>{t(i.category_name)}</td>
                    <td>{i.location_name || t('Not assigned')}</td>
                    <td className="whitespace-nowrap">{money(i.current_value)}</td>
                    <td>
                      <Badge status={i.status} />
                    </td>
                    <td>
                      <div className="flex gap-2">
                        <button className="btn btn-small" onClick={() => setEditing(i)}>
                          {t('Edit')}
                        </button>
                        <button
                          disabled={deleting === i.item_id}
                          className="btn btn-small text-red-700"
                          onClick={() => void remove(i)}
                        >
                          {t('Delete')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && (
              <p className="py-10 text-center text-slate-500">{t('No items found.')}</p>
            )}
          </div>
        )}
        <p className="mt-4 text-xs text-slate-500">
          {rows.length} {t('items')}
        </p>
      </Panel>
      {editing !== undefined && (
        <ItemForm
          item={editing || undefined}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            items.reload();
          }}
        />
      )}
    </>
  );
}
export function ItemDetail() {
  const { id } = useParams(),
    [params] = useSearchParams(),
    item = useLoad<Item>('/items/' + (id || params.get('id'))),
    money = useMoney(),
    { t } = useLanguage(),
    [editing, setEditing] = useState(false);
  if (item.loading) return <Loading />;
  const i = item.data;
  return (
    <>
      <PageTitle title="Item details" />
      <ErrorNotice message={item.error} />
      {i && (
        <Panel>
          <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-3xl font-semibold">{i.name}</h2>
              <p className="mt-2 text-slate-500">
                {[i.brand, i.model].filter(Boolean).join(' · ')}
              </p>
            </div>
            <Badge status={i.status} />
          </div>
          <dl className="grid gap-6 sm:grid-cols-2">
            {[
              ['Category', t(i.category_name)],
              ['Location', i.location_name],
              ['Serial number', i.serial_number],
              ['Purchase price', money(i.purchase_price)],
              ['Current value', money(i.current_value)],
              ['Purchase date', day(i.purchase_date)],
              ['Condition', t(i.condition || 'Not recorded')],
              ['Notes', i.description],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-slate-500">{t(k!)}</dt>
                <dd className="mt-1 break-words">{v || t('Not recorded')}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-8 flex flex-wrap gap-3">
            <button className="btn btn-primary" onClick={() => setEditing(true)}>
              {t('Edit item')}
            </button>
            <Link className="btn" to={'/warranty?item=' + i.item_id}>
              {t('Warranty')}
            </Link>
            <Link className="btn" to={'/maintenance?item=' + i.item_id}>
              {t('Maintenance')}
            </Link>
          </div>
        </Panel>
      )}
      {i && editing && (
        <ItemForm
          item={i}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            item.reload();
          }}
        />
      )}
    </>
  );
}
