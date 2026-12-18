import { queryOptions } from "@tanstack/react-query";
import { getPet, getPublicPet, listPets } from "./pets.functions";

export const petsQuery = (q: string) =>
  queryOptions({ queryKey: ["pets", q], queryFn: () => listPets({ data: { q } }) });

export const petQuery = (slug: string) =>
  queryOptions({ queryKey: ["pet", slug], queryFn: () => getPet({ data: { slug } }) });

export const publicPetQuery = (slug: string) =>
  queryOptions({ queryKey: ["public-pet", slug], queryFn: () => getPublicPet({ data: { slug } }) });
