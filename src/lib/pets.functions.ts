import { createServerFn } from "@tanstack/react-start";
import { notFound } from "@tanstack/react-router";
import { z } from "zod";
import {
  RECORD_TYPES,
  SEXES,
  SPECIES,
  isValidMicrochip,
  normalizeWhatsapp,
  toPublicPet,
  todayInArgentina,
} from "./pet-rules";
import {
  deleteRecord,
  fetchPetWithRecords,
  fetchPets,
  insertPet,
  insertRecord,
  updateLost,
  updatePetPhoto,
  updateRecord,
} from "./pets.server";

const slugInput = z.object({ slug: z.string().min(1).max(80) });
const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  text(max)
    .nullish()
    .transform((v) => (v ? v : null));
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida");

const listPetsInput = z.object({ q: z.string().max(200).default("") });
const setLostModeInput = slugInput.extend({ isLost: z.boolean() });
const updatePetPhotoInput = slugInput.extend({
  photoUrl: z
    .string()
    .trim()
    .url("URL de foto inválida")
    .refine((v) => v.startsWith("https://"), "La foto debe usar HTTPS"),
});

export const listPets = createServerFn({ method: "GET" }).handler(async (ctx: unknown) => {
  const raw =
    ctx && typeof ctx === "object" && "data" in ctx
      ? (ctx as { data?: unknown }).data
      : ctx;
  const parsed = listPetsInput.parse(raw ?? {});
  return fetchPets(parsed.q);
});

export const listLostPets = createServerFn({ method: "GET" }).handler(async () => {
  const pets = await fetchPets("");
  return pets.filter((pet) => Boolean((pet as { is_lost?: boolean }).is_lost));
});

export const getPet = createServerFn({ method: "GET" }).handler(async (ctx: unknown) => {
  const raw =
    ctx && typeof ctx === "object" && "data" in ctx
      ? (ctx as { data?: unknown }).data
      : ctx;
  const data = slugInput.parse(raw);
  const found = await fetchPetWithRecords(data.slug);
  if (!found) throw notFound();
  return { ...found, today: todayInArgentina() };
});

/** What the QR tag shows to anyone: only the fields toPublicPet lists. */
export const getPublicPet = createServerFn({ method: "GET" }).handler(async (ctx: unknown) => {
  const raw =
    ctx && typeof ctx === "object" && "data" in ctx
      ? (ctx as { data?: unknown }).data
      : ctx;
  const data = slugInput.parse(raw);
  const found = await fetchPetWithRecords(data.slug);
  if (!found) throw notFound();
  return toPublicPet(found.pet, found.records, todayInArgentina());
});

const newPet = z.object({
  microchip: z
    .string()
    .trim()
    .refine(isValidMicrochip, "El microchip debe tener exactamente 15 dígitos"),
  name: text(60).min(1, "Falta el nombre"),
  species: z.enum(SPECIES),
  breed: text(60),
  sex: z.enum(SEXES),
  neutered: z.boolean(),
  color: text(60),
  medical_alert: optionalText(200),
  tutor_name: text(80).min(1, "Falta el nombre del tutor"),
  tutor_whatsapp: z.string().transform((v, ctx) => {
    const n = normalizeWhatsapp(v);
    if (!n) {
      ctx.addIssue({
        code: "custom",
        message: "El WhatsApp debe tener código de área y número (10 dígitos)",
      });
      return z.NEVER;
    }
    return n;
  }),
});

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Revisá los datos";
}

export const createPet = createServerFn({ method: "POST" }).handler(async (ctx: unknown) => {
  const raw =
    ctx && typeof ctx === "object" && "data" in ctx
      ? (ctx as { data?: unknown }).data
      : ctx;
  const parsed = newPet.safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: firstIssue(parsed.error) };
  return insertPet(parsed.data);
});

const newRecord = z.object({
  slug: slugInput.shape.slug,
  type: z.enum(RECORD_TYPES),
  title: text(100).min(1, "Falta el título"),
  batch: optionalText(100),
  applied_on: isoDate,
  next_due: isoDate.nullish().transform((v) => (v ? v : null)),
  notes: optionalText(1000),
  vet_name: text(80).min(1, "Falta el nombre del veterinario"),
  vet_license: text(40).min(1, "Falta la matrícula"),
});

const editRecord = newRecord.extend({
  id: z.string().min(1, "Falta el ID del registro"),
});

const removeRecord = z.object({
  slug: slugInput.shape.slug,
  id: z.string().min(1, "Falta el ID del registro"),
});

export const addHealthRecord = createServerFn({ method: "POST" }).handler(async (ctx: unknown) => {
  const raw =
    ctx && typeof ctx === "object" && "data" in ctx
      ? (ctx as { data?: unknown }).data
      : ctx;
  const parsed = newRecord.safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: firstIssue(parsed.error) };
  const { slug, ...record } = parsed.data;
  return insertRecord(slug, record);
});

export const updateHealthRecord = createServerFn({ method: "POST" }).handler(async (ctx: unknown) => {
  const raw =
    ctx && typeof ctx === "object" && "data" in ctx
      ? (ctx as { data?: unknown }).data
      : ctx;
  const parsed = editRecord.safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: firstIssue(parsed.error) };
  const { slug, id, ...record } = parsed.data;
  return updateRecord(slug, id, record);
});

export const deleteHealthRecord = createServerFn({ method: "POST" }).handler(async (ctx: unknown) => {
  const raw =
    ctx && typeof ctx === "object" && "data" in ctx
      ? (ctx as { data?: unknown }).data
      : ctx;
  const parsed = removeRecord.safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: firstIssue(parsed.error) };
  return deleteRecord(parsed.data.slug, parsed.data.id);
});

export const setLostMode = createServerFn({ method: "POST" }).handler(async (ctx: unknown) => {
  const raw =
    ctx && typeof ctx === "object" && "data" in ctx
      ? (ctx as { data?: unknown }).data
      : ctx;
  const data = setLostModeInput.parse(raw);
  return updateLost(data.slug, data.isLost);
});

export const updatePetPhotoFn = createServerFn({ method: "POST" }).handler(async (ctx: unknown) => {
  const raw =
    ctx && typeof ctx === "object" && "data" in ctx
      ? (ctx as { data?: unknown }).data
      : ctx;
  const parsed = updatePetPhotoInput.safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: firstIssue(parsed.error) };
  return updatePetPhoto(parsed.data.slug, parsed.data.photoUrl);
});
