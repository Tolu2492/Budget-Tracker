import {z} from 'zod';

export const registerSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8).max(200),
});
export const loginSchema = registerSchema;

export const budgetCreateSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  amount: z.number().nonnegative(),
  category_id: z.string().min(1).max(80),
});
export const budgetUpdateSchema = budgetCreateSchema.partial();

export const txCreateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  name: z.string().min(1).max(160),
  category_id: z.string().min(1).max(80),
  amount: z.number(),
});

export const txCategoryUpdateSchema = z.object({
  category_id: z.string().min(1).max(80),
});

export const merchantOverrideSchema = z.object({
  merchant: z.string().min(1).max(160),
  category_id: z.string().min(1).max(80),
});

export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(10),
  offset: z.coerce.number().int().min(0).default(0),
});

export const monthQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
});
