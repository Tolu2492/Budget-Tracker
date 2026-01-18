import {z} from 'zod';
//user register and login
export const registerSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8).max(200),
});
export const loginSchema = registerSchema;

//budget name is identical to category in this simplified model.
export const budgetCreateSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  amount: z.number().nonnegative(),
  category: z.string().min(1).max(60),
});
//partial schema for updates
export const budgetUpdateSchema = budgetCreateSchema.partial();
//transaction creation schema
export const txCreateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  name: z.string().min(1).max(120),
  category: z.string().min(1).max(60),
  amount: z.number(),
});
//pagination and month query schemas
export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});
export const monthQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
});
