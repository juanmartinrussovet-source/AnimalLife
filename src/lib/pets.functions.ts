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
import { fetchPetWithRecords, fetchPets, insertPet, insertRecord, updateLost } from "./pets.server";

const slugInput = z.object({ slug: z.string().min(1).max(80) });
const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  text(max)
    .nullish()
    .transform((v) => (v ? v : null));
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida");

export const listPets = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ q: z.string().max(200).default("") }).parse(d ?? {}))
  .handler(async ({ data }) => fetchPets(data.q));

export const getPet = createServerFn({ method: "GET" })
  .inputValidator((d) => slugInput.parse(d))
  .handler(async ({ data }) => {
    const found = await fetchPetWithRecords(data.slug);
    if (!found) throw notFound();
    return { ...found, today: todayInArgentina() };
  });

/** What the QR tag shows to anyone: only the fields toPublicPet lists. */
export const getPublicPet = createServerFn({ method: "GET" })
  .inputValidator((d) => slugInput.parse(d))
  .handler(async ({ data }) => {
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

export const createPet = createServerFn({ method: "POST" })
  .inputValidator((d) => newPet.safeParse(d))
  .handler(async ({ data }) => {
    if (!data.success) return { ok: false as const, error: firstIssue(data.error) };
    return insertPet(data.data);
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

export const addHealthRecord = createServerFn({ method: "POST" })
  .inputValidator((d) => newRecord.safeParse(d))
  .handler(async ({ data }) => {
    if (!data.success) return { ok: false as const, error: firstIssue(data.error) };
    const { slug, ...record } = data.data;
    return insertRecord(slug, record);
  });

export const setLostMode = createServerFn({ method: "POST" })
  .inputValidator((d) => slugInput.extend({ isLost: z.boolean() }).parse(d))
  .handler(async ({ data }) => updateLost(data.slug, data.isLost));
