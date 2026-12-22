import "server-only"
import type { UtilityDb } from "./server"

export const badgeProofBucket = "badge-proofs"

export async function removeReviewedProof(db: UtilityDb, owner: string, path: string) {
  const removal = await db.storage.from(badgeProofBucket).remove([path])
  if (removal.error) return false
  const update = await db.from("utility_verifications").update({
    proof_path: null, document_deleted_at: new Date().toISOString(),
  }).eq("owner_id", owner).eq("proof_path", path).in("status", ["approved", "rejected"])
  return !update.error
}

export async function retryReviewedProofs(db: UtilityDb) {
  const { data, error } = await db.from("utility_verifications").select("owner_id,proof_path")
    .in("status", ["approved", "rejected"]).not("proof_path", "is", null).limit(20)
  if (error) throw error
  return Promise.all(data.map(row => removeReviewedProof(db, row.owner_id, row.proof_path)))
}
