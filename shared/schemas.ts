import { z } from 'zod';

export const idSchema = z
  .union([z.number(), z.string().trim().regex(/^\d+$/)])
  .transform((v) => Number(v))
  .pipe(z.number().int().positive().max(2147483647));
const blank = (value: unknown) => (value === '' || value == null ? null : value);
const text = (max: number) => z.preprocess(blank, z.string().trim().max(max).nullable().optional());
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(v);
    return Number.isFinite(d.valueOf()) && d.toISOString().slice(0, 10) === v;
  }, 'Choose a valid date.');
const optionalDate = z.preprocess(blank, date.nullable().optional());
export const moneySchema = z
  .union([
    z.number(),
    z
      .string()
      .trim()
      .regex(/^\d+(\.\d{1,2})?$/, 'Enter a valid non-negative amount.'),
  ])
  .transform((v) => Number(v))
  .pipe(
    z
      .number()
      .finite()
      .min(0)
      .max(9999999999.99)
      .refine(
        (v) => Math.abs(v * 100 - Math.round(v * 100)) < 0.0001,
        'Use at most two decimal places.',
      ),
  );
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(100),
  password: z
    .string()
    .min(1)
    .refine((v) => new TextEncoder().encode(v).length <= 72),
});
export const registerSchema = loginSchema.extend({
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_.-]{3,50}$/),
  full_name: z.string().trim().min(1).max(100),
  password: z
    .string()
    .min(6)
    .refine((v) => new TextEncoder().encode(v).length <= 72, 'Password must not exceed 72 bytes.'),
});
export const itemSchema = z.object({
  category_id: idSchema,
  location_id: z.preprocess(blank, idSchema.nullable().optional()),
  name: z.string().trim().min( 1).max(150),
  brand: text(100),
  model: text(100),
  serial_number: text(100),
  purchase_price: z.preprocess(blank, moneySchema.nullable().optional()),
  current_value: z.preprocess(blank, moneySchema.nullable().optional()),
  purchase_date: optionalDate,
  condition: z.enum(['New', 'Like New', 'Good', 'Fair', 'Poor']).nullable().optional(),
  status: z.enum(['Active', 'Attention', 'Sold', 'Archived']).default('Active'),
  description: text(10000),
});
export const locationSchema = z.object({
  location_name: z.string().trim().min(1).max(100),
  description: text(255),
});
export const warrantySchema = z
  .object({
    item_id: idSchema,
    provider: text(100),
    warranty_number: text(100),
    start_date: optionalDate,
    end_date: date,
    terms: text(10000),
  })
  .refine((v) => !v.start_date || v.end_date >= v.start_date, {
    message: 'End date must not be before start date.',
    path: ['end_date'],
  });
export const maintenanceSchema = z
  .object({
    item_id: idSchema,
    maintenance_date: date,
    type: z.string().trim().min(1).max(50),
    cost: z.preprocess((v) => (v == null || v === '' ? 0 : v), moneySchema).default(0),
    description: text(10000),
    service_provider: text(100),
    next_service_date: optionalDate,
  })
  .refine((v) => !v.next_service_date || v.next_service_date >= v.maintenance_date, {
    message: 'Next service date must not be before service date.',
    path: ['next_service_date'],
  });
export const aiSchema = z
  .object({
    mode: z.enum(['chat', 'analysis', 'recommendation', 'security']).default('chat'),
    message: z.string().max(2000).default(''),
    consent: z.literal(true, { error: 'Please allow sending your inventory summary to OpenAI.' }),
    language: z.enum(['th', 'en']).default('th'),
    history: z
      .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(2000) }))
      .max(6)
      .default([]),
  })
  .refine((v) => v.mode !== 'chat' || !!v.message.trim(), 'Enter a question.');
export type ItemInput = z.infer<typeof itemSchema>;
