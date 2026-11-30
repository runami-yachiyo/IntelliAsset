import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, errorText, type Care as CareRecord, type Item } from '../api';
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
import { warrantySchema, maintenanceSchema } from '../../../shared/schemas';
export default function Care({ warranty }: { warranty: boolean }) {
  const resource = warranty ? 'warranties' : 'maintenance',
    records = useLoad<CareRecord[]>('/' + resource),
    items = useLoad<Item[]>('/items'),
    { t } = useLanguage(),
    money = useMoney(),
    [params] = useSearchParams();
  const [editing, setEditing] = useState<CareRecord | null | undefined>(),
    [query, setQuery] = useState(''),
    [status, setStatus] = useState(params.get('status') || 'all'),
    [error, setError] = useState(''),
    [busyDelete, setBusyDelete] = useState<number>();
  const key = (r: CareRecord) => (warranty ? r.warranty_id : r.maintenance_id)!;
  const rows =
    records.data?.filter(
      (r) =>
        (!params.get('item') || String(r.item_id) === params.get('item')) &&
        (status === 'all' || r.care_status === status) &&
        [r.item_name, r.provider, r.type, r.service_provider].some((v) =>
          v?.toLowerCase().includes(query.toLowerCase()),
        ),
    ) || [];
  const remove = async (r: CareRecord) => {
    if (!confirm(t('Delete this record?'))) return;
    setBusyDelete(key(r));
    try {
      await api.delete('/' + resource + '/' + key(r));
      records.reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusyDelete(undefined);
    }
  };
  return (
    <>
      <PageTitle
        title={warranty ? 'Warranty' : 'Maintenance'}
        description={
          warranty
            ? 'A little peace of mind for the things you own.'
            : 'Care today. Keep for longer.'
        }
      >
        <button className="btn btn-primary" onClick={() => setEditing(null)}>
          + {t('Add record')}
        </button>
      </PageTitle>
      <ErrorNotice message={records.error || error} />
      <Panel>
        <div className="mb-6 flex flex-wrap gap-3">
          <input
            className="input min-w-40 flex-1"
            aria-label={t('Search records')}
            placeholder={t('Search records')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className="input w-auto"
            aria-label={t('Status')}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {[
              'all',
              ...(warranty
                ? ['Covered', 'Expiring', 'Expired', 'Recorded']
                : ['Recorded', 'Due soon', 'Overdue']),
            ].map((s) => (
              <option key={s} value={s}>
                {t(s === 'all' ? 'All statuses' : s)}
              </option>
            ))}
          </select>
        </div>
        {records.loading ? (
          <Loading />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    'Item',
                    warranty ? 'Provider' : 'Type',
                    warranty ? 'End date' : 'Service date',
                    'Status',
                    'Actions',
                  ].map((s) => (
                    <th key={s}>{t(s)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={key(r)}>
                    <td>
                      <Link to={'/items/' + r.item_id} className="font-semibold">
                        {r.item_name}
                      </Link>
                    </td>
                    <td>{warranty ? r.provider : r.type}</td>
                    <td>{day(warranty ? r.end_date : r.maintenance_date)}</td>
                    <td>
                      <Badge status={r.care_status} />
                      {!warranty && (
                        <small className="mt-1 block text-slate-500">
                          {money(r.cost)} · {day(r.next_service_date) || '—'}
                        </small>
                      )}
                    </td>
                    <td>
                      <div className="flex gap-2">
                        <button className="btn btn-small" onClick={() => setEditing(r)}>
                          {t('Edit')}
                        </button>
                        <button
                          disabled={busyDelete === key(r)}
                          className="btn btn-small text-red-700"
                          onClick={() => void remove(r)}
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
              <p className="py-10 text-center text-slate-500">
                {t('No records found. Add a record to get started.')}
              </p>
            )}
          </div>
        )}
      </Panel>
      {editing !== undefined && (
        <CareForm
          warranty={warranty}
          record={editing || undefined}
          items={items.data || []}
          initialItem={params.get('item') || ''}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            records.reload();
          }}
        />
      )}
    </>
  );
}
function CareForm({
  warranty,
  record,
  items,
  initialItem,
  onClose,
  onSaved,
}: {
  warranty: boolean;
  record?: CareRecord;
  items: Item[];
  initialItem: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const f = useSubmit(),
    { t } = useLanguage(),
    today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  return (
    <Modal
      title={record ? 'Edit record' : 'Add record'}
      onClose={() => {
        if (!f.busy) onClose();
      }}
    >
      <form
        onSubmit={(e) =>
          void f.submit(e, async (values) => {
            const body = (warranty ? warrantySchema : maintenanceSchema).parse(values);
            const id = record ? (warranty ? record.warranty_id : record.maintenance_id) : null;
            await api.request({
              url: '/' + (warranty ? 'warranties' : 'maintenance') + (id ? '/' + id : ''),
              method: id ? 'PUT' : 'POST',
              data: body,
            });
            onSaved();
          })
        }
      >
        <fieldset disabled={f.busy} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field
              label="Item"
              name="item_id"
              defaultValue={record?.item_id || initialItem}
              required
            >
              <option value="">{t('Select an item')}</option>
              {items.map((i) => (
                <option key={i.item_id} value={i.item_id}>
                  {i.name}
                </option>
              ))}
            </Field>
          </div>
          {warranty ? (
            <>
              <Field label="Provider" name="provider" defaultValue={record?.provider} />
              <Field
                label="Warranty number"
                name="warranty_number"
                defaultValue={record?.warranty_number}
              />
              <Field
                label="Start date"
                name="start_date"
                type="date"
                defaultValue={day(record?.start_date)}
              />
              <Field
                label="End date"
                name="end_date"
                type="date"
                defaultValue={day(record?.end_date)}
                required
              />
              <div className="sm:col-span-2">
                <Field label="Terms" name="terms" type="textarea" defaultValue={record?.terms} />
              </div>
            </>
          ) : (
            <>
              <Field
                label="Service date"
                name="maintenance_date"
                type="date"
                defaultValue={day(record?.maintenance_date) || today}
                required
              />
              <Field label="Type" name="type" defaultValue={record?.type} required />
              <Field label="Cost" name="cost" type="number" defaultValue={record?.cost ?? 0} />
              <Field
                label="Service provider"
                name="service_provider"
                defaultValue={record?.service_provider}
              />
              <Field
                label="Next service date"
                name="next_service_date"
                type="date"
                defaultValue={day(record?.next_service_date)}
              />
              <div className="sm:col-span-2">
                <Field
                  label="Notes"
                  name="description"
                  type="textarea"
                  defaultValue={record?.description}
                />
              </div>
            </>
          )}
          <div className="sm:col-span-2">
            <ErrorNotice message={f.error} />
            <SaveButton busy={f.busy} label="Save record" />
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
