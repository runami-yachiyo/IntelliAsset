import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText, type Category, type Location, type Item } from '../api';
import { useLanguage } from '../providers';
import {
  ErrorNotice,
  Field,
  Loading,
  Modal,
  PageTitle,
  Panel,
  SaveButton,
  useLoad,
  useMoney,
  useSubmit,
} from '../ui';
import { locationSchema } from '../../../shared/schemas';
export default function Collections({ locations = false }: { locations?: boolean }) {
  const data = useLoad<(Category | Location)[]>(locations ? '/locations' : '/categories'),
    items = useLoad<Item[]>('/items'),
    { t } = useLanguage(),
    money = useMoney(),
    [editing, setEditing] = useState<Location | null | undefined>(),
    [error, setError] = useState('');
  const remove = async (l: Location) => {
    if (!confirm(t('Delete this location?') + ' ' + l.location_name)) return;
    try {
      await api.delete('/locations/' + l.location_id);
      data.reload();
      items.reload();
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <>
      <PageTitle
        title={locations ? 'Locations' : 'Categories'}
        description="A place for everything."
      >
        {locations && (
          <button className="btn btn-primary" onClick={() => setEditing(null)}>
            + {t('Add location')}
          </button>
        )}
      </PageTitle>
      <ErrorNotice message={data.error || items.error || error} />
      {data.loading ? (
        <Loading />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {data.data?.map((group) => {
            const loc = 'location_id' in group,
              id = loc ? group.location_id : group.category_id,
              name = loc ? group.location_name : group.category_name,
              subset =
                items.data?.filter((i) => (loc ? i.location_id : i.category_id) === id) || [];
            return (
              <Panel key={id} className="collection-card flex flex-col">
                <Link
                  to={'/inventory?' + (loc ? 'location' : 'category') + '=' + id}
                  className="block"
                >
                  <div className="mb-9 flex justify-between text-[#477eae]">
                    <span aria-hidden="true" className="collection-icon text-3xl">
                      {loc ? '⌖' : '◇'}
                    </span>
                    <span className="rounded-full bg-[#e5f0fc] px-3 py-1 text-xs">
                      {subset.length}
                    </span>
                  </div>
                  <h2 className="text-xl font-semibold">{loc ? name : t(name)}</h2>
                  <p className="mt-2 text-sm text-slate-500">
                    {subset.length} {t('items')} ·{' '}
                    {money(subset.reduce((n, i) => n + Number(i.current_value || 0), 0))}
                  </p>
                  <p className="mt-3 text-sm text-slate-500">{group.description}</p>
                </Link>
                {loc && (
                  <div className="mt-6 flex gap-2 border-t border-slate-100 pt-4">
                    <button className="btn btn-small" onClick={() => setEditing(group)}>
                      {t('Edit')}
                    </button>
                    <button
                      className="btn btn-small text-red-700"
                      onClick={() => void remove(group)}
                    >
                      {t('Delete')}
                    </button>
                  </div>
                )}
              </Panel>
            );
          })}
          {!data.data?.length && (
            <Panel>
              <p>{t('No locations yet.')}</p>
            </Panel>
          )}
        </div>
      )}
      {editing !== undefined && (
        <LocationForm
          record={editing || undefined}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            data.reload();
          }}
        />
      )}
    </>
  );
}
function LocationForm({
  record,
  onClose,
  onSaved,
}: {
  record?: Location;
  onClose: () => void;
  onSaved: () => void;
}) {
  const f = useSubmit();
  return (
    <Modal
      title={record ? 'Edit location' : 'Add location'}
      onClose={() => {
        if (!f.busy) onClose();
      }}
    >
      <form
        onSubmit={(e) =>
          void f.submit(e, async (values) => {
            await api.request({
              url: '/locations' + (record ? '/' + record.location_id : ''),
              method: record ? 'PUT' : 'POST',
              data: locationSchema.parse(values),
            });
            onSaved();
          })
        }
      >
        <fieldset disabled={f.busy} className="space-y-4">
          <Field
            label="Location name"
            name="location_name"
            defaultValue={record?.location_name}
            required
          />
          <Field
            label="Description"
            name="description"
            type="textarea"
            defaultValue={record?.description}
          />
          <ErrorNotice message={f.error} />
          <SaveButton busy={f.busy} />
        </fieldset>
      </form>
    </Modal>
  );
}
