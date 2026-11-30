import { Router } from 'express';
import { db, query, Prisma } from './db';
import { HttpError } from './http';
import {
  idSchema,
  itemSchema,
  locationSchema,
  warrantySchema,
  maintenanceSchema,
} from '../../shared/schemas';
export const itemRouter = Router(),
  locationRouter = Router(),
  categoryRouter = Router(),
  dashboardRouter = Router(),
  auditRouter = Router();
const includeItem = { categories: true, locations: true } as const;
const itemOutput = (i: Prisma.itemsGetPayload<{ include: typeof includeItem }>) => {
  const { categories, locations, ...item } = i;
  return {
    ...item,
    category_name: categories.category_name,
    location_name: locations?.user_id === item.user_id ? locations.location_name : null,
  };
};
const date = (value: string | null | undefined) =>
  value ? new Date(value + 'T00:00:00.000Z') : null;
itemRouter.get('/', async (req, res) =>
  res.json({
    success: true,
    data: (
      await db.items.findMany({
        where: { user_id: req.user.user_id },
        include: includeItem,
        orderBy: { item_id: 'desc' },
      })
    ).map(itemOutput),
  }),
);
itemRouter.get('/:id', async (req, res) => {
  const item = await db.items.findFirst({
    where: { item_id: idSchema.parse(req.params.id), user_id: req.user.user_id },
    include: includeItem,
  });
  if (!item) throw new HttpError(404, 'Item not found.');
  res.json({ success: true, data: itemOutput(item) });
});
for (const method of ['post', 'put'] as const)
  itemRouter[method](method === 'post' ? '/' : '/:id', async (req, res) => {
    const owner = req.user.user_id,
      id = method === 'put' ? idSchema.parse((req.params as Record<string, string>).id) : null;
    const body = itemSchema.parse(req.body);
    const item = await db.$transaction(async (tx) => {
      if (id && !(await tx.items.findFirst({ where: { item_id: id, user_id: owner } })))
        throw new HttpError(404, 'Item not found.');
      if (!(await tx.categories.findUnique({ where: { category_id: body.category_id } })))
        throw new HttpError(400, 'Choose a valid category.');
      if (
        body.location_id &&
        !(await tx.locations.findFirst({
          where: { location_id: body.location_id, user_id: owner },
        }))
      )
        throw new HttpError(400, 'Choose a location belonging to your account.');
      const data = {
        ...body,
        user_id: owner,
        purchase_date: date(body.purchase_date),
        updated_at: new Date(),
      };
      if (id) {
        const changed = await tx.items.updateMany({ where: { item_id: id, user_id: owner }, data });
        if (!changed.count) throw new HttpError(404, 'Item not found.');
        return tx.items.findUniqueOrThrow({ where: { item_id: id }, include: includeItem });
      }
      return tx.items.create({ data, include: includeItem });
    });
    res.status(id ? 200 : 201).json({ success: true, data: itemOutput(item) });
  });
itemRouter.delete('/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const result = await db.items.deleteMany({ where: { item_id: id, user_id: req.user.user_id } });
  if (!result.count) throw new HttpError(404, 'Item not found.');
  res.json({ success: true, data: { item_id: id } });
});
categoryRouter.get('/', async (_req, res) =>
  res.json({
    success: true,
    data: await db.categories.findMany({ orderBy: { category_id: 'asc' } }),
  }),
);
locationRouter.get('/', async (req, res) =>
  res.json({
    success: true,
    data: await db.locations.findMany({
      where: { user_id: req.user.user_id },
      orderBy: { location_id: 'asc' },
    }),
  }),
);
locationRouter.post('/', async (req, res) =>
  res.status(201).json({
    success: true,
    data: await db.locations.create({
      data: { ...locationSchema.parse(req.body), user_id: req.user.user_id },
    }),
  }),
);
locationRouter.put('/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id),
    data = locationSchema.parse(req.body);
  const changed = await db.locations.updateMany({
    where: { location_id: id, user_id: req.user.user_id },
    data,
  });
  if (!changed.count) throw new HttpError(404, 'Record not found.');
  res.json({ success: true, data: await db.locations.findUnique({ where: { location_id: id } }) });
});
locationRouter.delete('/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id);
  if (
    !(await db.locations.deleteMany({ where: { location_id: id, user_id: req.user.user_id } }))
      .count
  )
    throw new HttpError(404, 'Record not found.');
  res.json({ success: true, data: { location_id: id } });
});

export function careRouter(kind: 'warranties' | 'maintenance') {
  const router = Router(),
    warranty = kind === 'warranties';
  router.get('/', async (req, res) => {
    const owner = req.user.user_id;
    const today = (await query<{ day: string }>('SELECT CURRENT_DATE::text AS day')).rows[0].day;
    const soon = new Date(today + 'T00:00:00Z');
    soon.setUTCDate(soon.getUTCDate() + 30);
    const end = soon.toISOString().slice(0, 10);
    const day = (d: Date | null) => d?.toISOString().slice(0, 10) || null;
    if (warranty) {
      const records = await db.warranties.findMany({
        where: { items: { user_id: owner } },
        include: { items: { select: { name: true, status: true } } },
        orderBy: [{ end_date: 'asc' }, { warranty_id: 'desc' }],
      });
      return res.json({
        success: true,
        data: records.map(({ items, ...r }) => ({
          ...r,
          item_name: items.name,
          item_status: items.status,
          care_status: !r.end_date
            ? 'Recorded'
            : day(r.end_date)! < today
              ? 'Expired'
              : day(r.end_date)! <= end
                ? 'Expiring'
                : 'Covered',
        })),
      });
    }
    const records = await db.maintenance.findMany({
      where: { items: { user_id: owner } },
      include: { items: { select: { name: true, status: true } } },
      orderBy: [{ maintenance_date: 'desc' }, { maintenance_id: 'desc' }],
    });
    const latest = new Set<number>();
    res.json({
      success: true,
      data: records.map(({ items, ...r }) => {
        const old = latest.has(r.item_id);
        latest.add(r.item_id);
        return {
          ...r,
          item_name: items.name,
          item_status: items.status,
          care_status:
            old || ['Sold', 'Archived'].includes(items.status) || !r.next_service_date
              ? 'Recorded'
              : day(r.next_service_date)! < today
                ? 'Overdue'
                : day(r.next_service_date)! <= end
                  ? 'Due soon'
                  : 'Recorded',
        };
      }),
    });
  });
  for (const method of ['post', 'put'] as const)
    router[method](method === 'post' ? '/' : '/:id', async (req, res) => {
      const owner = req.user.user_id,
        id = method === 'put' ? idSchema.parse((req.params as Record<string, string>).id) : null;
      const body = (warranty ? warrantySchema : maintenanceSchema).parse(req.body);
      const result = await db.$transaction(async (tx) => {
        if (id) {
          const rows = await tx.$queryRawUnsafe<{ id: number }[]>(
            warranty
              ? 'SELECT w.warranty_id AS id FROM warranties w JOIN items i USING(item_id) WHERE w.warranty_id=$1 AND i.user_id=$2 FOR UPDATE OF w'
              : 'SELECT m.maintenance_id AS id FROM maintenance m JOIN items i USING(item_id) WHERE m.maintenance_id=$1 AND i.user_id=$2 FOR UPDATE OF m',
            id,
            owner,
          );
          if (!rows.length) throw new HttpError(404, 'Record not found.');
        }
        const parent = await tx.$queryRaw<
          { item_id: number }[]
        >`SELECT item_id FROM items WHERE item_id=${body.item_id} AND user_id=${owner} FOR SHARE`;
        if (!parent.length) throw new HttpError(404, 'Item not found.');
        if (warranty) {
          const b = warrantySchema.parse(body),
            data = { ...b, start_date: date(b.start_date), end_date: date(b.end_date) };
          return id
            ? tx.warranties.update({ where: { warranty_id: id }, data })
            : tx.warranties.create({ data });
        }
        const b = maintenanceSchema.parse(body),
          data = {
            ...b,
            maintenance_date: date(b.maintenance_date)!,
            next_service_date: date(b.next_service_date),
          };
        return id
          ? tx.maintenance.update({ where: { maintenance_id: id }, data })
          : tx.maintenance.create({ data });
      });
      res.status(id ? 200 : 201).json({ success: true, data: result });
    });
  router.delete('/:id', async (req, res) => {
    const id = idSchema.parse(req.params.id),
      where = { items: { user_id: req.user.user_id } };
    const changed = warranty
      ? await db.warranties.deleteMany({ where: { ...where, warranty_id: id } })
      : await db.maintenance.deleteMany({ where: { ...where, maintenance_id: id } });
    if (!changed.count) throw new HttpError(404, 'Record not found.');
    res.json({ success: true, data: warranty ? { warranty_id: id } : { maintenance_id: id } });
  });
  return router;
}

export async function insights(owner: number) {
  const [items, warranties, maintenance, failed] = await Promise.all([
    query<{
      total_items: number;
      total_value: number;
      categories: number;
      attention_items: number;
      unlocated_items: number;
    }>(
      `SELECT COUNT(*)::int AS total_items,COALESCE(SUM(current_value),0)::float8 AS total_value,COUNT(DISTINCT category_id)::int AS categories,COUNT(*) FILTER(WHERE status='Attention')::int AS attention_items,COUNT(*) FILTER(WHERE location_id IS NULL)::int AS unlocated_items FROM items WHERE user_id=$1`,
      [owner],
    ),
    query<Record<string, number>>(
      `SELECT COUNT(*) FILTER(WHERE w.end_date>=CURRENT_DATE)::int AS covered,COUNT(*) FILTER(WHERE w.end_date BETWEEN CURRENT_DATE AND CURRENT_DATE+30)::int AS expiring,COUNT(*) FILTER(WHERE w.end_date<CURRENT_DATE)::int AS expired FROM warranties w JOIN items i USING(item_id) WHERE i.user_id=$1 AND i.status NOT IN ('Sold','Archived')`,
      [owner],
    ),
    query<Record<string, number>>(
      `SELECT COUNT(*)::int AS records,COALESCE(SUM(m.cost),0)::float8 AS total_cost,COUNT(*) FILTER(WHERE m.next_service_date<CURRENT_DATE AND i.status NOT IN ('Sold','Archived') AND NOT EXISTS(SELECT 1 FROM maintenance newer WHERE newer.item_id=m.item_id AND (newer.maintenance_date,newer.maintenance_id)>(m.maintenance_date,m.maintenance_id)))::int AS overdue,COUNT(*) FILTER(WHERE m.next_service_date BETWEEN CURRENT_DATE AND CURRENT_DATE+30 AND i.status NOT IN ('Sold','Archived') AND NOT EXISTS(SELECT 1 FROM maintenance newer WHERE newer.item_id=m.item_id AND (newer.maintenance_date,newer.maintenance_id)>(m.maintenance_date,m.maintenance_id)))::int AS due_soon FROM maintenance m JOIN items i USING(item_id) WHERE i.user_id=$1`,
      [owner],
    ),
    query<Record<string, number>>(
      `SELECT count(*)::int AS failed_logins FROM audit_logs WHERE user_id=$1 AND action='LOGIN' AND result='FAILED' AND created_at>now()-interval '7 days'`,
      [owner],
    ),
  ]);
  return {
    ...items.rows[0],
    warranty: warranties.rows[0],
    maintenance: maintenance.rows[0],
    security: failed.rows[0],
  };
}
export async function reminders(owner: number) {
  return (
    await query<{ kind: string; id: number; item_id: number; name: string; due_date: Date }>(
      `SELECT 'warranty' AS kind,w.warranty_id AS id,i.item_id,i.name,w.end_date AS due_date FROM warranties w JOIN items i USING(item_id) WHERE i.user_id=$1 AND i.status NOT IN ('Sold','Archived') AND w.end_date BETWEEN CURRENT_DATE AND CURRENT_DATE+30 UNION ALL SELECT 'maintenance',m.maintenance_id,i.item_id,i.name,m.next_service_date FROM maintenance m JOIN items i USING(item_id) WHERE i.user_id=$1 AND i.status NOT IN ('Sold','Archived') AND m.next_service_date<=CURRENT_DATE+30 AND NOT EXISTS(SELECT 1 FROM maintenance newer WHERE newer.item_id=m.item_id AND (newer.maintenance_date,newer.maintenance_id)>(m.maintenance_date,m.maintenance_id)) ORDER BY due_date,id LIMIT 30`,
      [owner],
    )
  ).rows;
}
dashboardRouter.get('/insights', async (req, res) =>
  res.json({ success: true, data: await insights(req.user.user_id) }),
);
dashboardRouter.get('/reminders', async (req, res) =>
  res.json({ success: true, data: await reminders(req.user.user_id) }),
);
dashboardRouter.get('/stats', async (req, res) => {
  const f = await insights(req.user.user_id);
  res.json({
    success: true,
    data: {
      totalItems: f.total_items,
      totalValue: f.total_value,
      attentionItems: f.attention_items,
      activeItems: await db.items.count({ where: { user_id: req.user.user_id, status: 'Active' } }),
    },
  });
});
auditRouter.get('/', async (req, res) => {
  const page = Math.max(1, Math.min(10000, Number.parseInt(String(req.query.page), 10) || 1)),
    owner = req.user.user_id;
  const [rows, total] = await Promise.all([
    query(
      `SELECT log_id,action,entity_type,entity_id,result,created_at,COALESCE(details->'record'->>'name',details->'record'->>'location_name','') AS record_name FROM audit_logs WHERE user_id=$1 ORDER BY created_at DESC,log_id DESC LIMIT 30 OFFSET $2`,
      [owner, (page - 1) * 30],
    ),
    db.audit_logs.count({ where: { user_id: owner } }),
  ]);
  res.json({ success: true, data: rows.rows, total, page });
});
