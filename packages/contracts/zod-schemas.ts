import { z } from "zod";
import { propertyTypes } from "./schema";

const labelColors = ["red", "yellow", "green", "blue", "purple"] as const;

export const uuidSchema = z.uuid();
export const entityTypeIdSchema = z.string().trim().min(1).max(64);
export const propertyIdSchema = z.string().trim().min(1).max(64);

export const propertyValueSchema = z.union([
  z.string().max(4000),
  z.number().finite(),
  z.boolean(),
  z.array(z.string().max(120)).max(100),
  z.null(),
]);

export const cardPropsSchema = z
  .record(propertyIdSchema, propertyValueSchema)
  .refine((r) => Object.keys(r).length <= 100, {
    message: "Too many properties on a card. / Слишком много свойств у карточки.",
  });

export const propertyFilterSchema = z.object({
  id: propertyIdSchema,
  value: z.union([z.string().max(512), z.number(), z.boolean(), z.null()]),
});

export const updatePropsInputSchema = z
  .object({
    id: uuidSchema,
    entityType: entityTypeIdSchema.optional(),
    props: cardPropsSchema.optional(),
    model: z.string().trim().min(1).max(96).optional(),
    reason: z.string().trim().min(1).max(500).optional(),
    requestId: uuidSchema.optional(),
    operationId: uuidSchema.optional(),
  })
  .strict();

export type UpdatePropsInput = z.infer<typeof updatePropsInputSchema>;

export const selectOptionSchema = z.object({
  id: propertyIdSchema,
  label: z.string().trim().min(1).max(80),
  color: z.enum(labelColors).optional(),
});

export const propertyDefSchema = z.object({
  id: propertyIdSchema,
  name: z.string().trim().min(1).max(80),
  type: z.enum(propertyTypes),
  icon: z.string().trim().max(32).optional(),
  color: z.string().trim().max(32).optional(),
  options: z.array(selectOptionSchema).max(60).optional(),
  showOnCard: z.boolean().optional(),
  single: z.boolean().optional(),
  multiple: z.boolean().optional(),
  defaultValue: propertyValueSchema.optional(),
});
