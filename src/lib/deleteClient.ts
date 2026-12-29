import { db } from "@/lib/db";

/**
 * Removes a client and everything that lives inside their portal.
 * Projects, onboarding items, milestones, activity, board cards, time entries
 * and sports fixtures cascade on the client row; invoices, proposals,
 * deliverables, tasks and enquiries only null their client_id, so tidy those
 * up first. Storage files in the private "files" bucket are left in place.
 */
export async function deleteClientCompletely(clientId: string) {
  for (const table of ["invoices", "proposals", "deliverables", "tasks", "enquiries"]) {
    const { error } = await db.from(table).delete().eq("client_id", clientId);
    if (error) throw error;
  }
  const { error: pe } = await db.from("projects").delete().eq("client_id", clientId);
  if (pe) throw pe;
  const { error } = await db.from("clients").delete().eq("id", clientId);
  if (error) throw error;
}
