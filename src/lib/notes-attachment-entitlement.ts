// Who may receive a signed download link for a note's attached file.
// The signed URL is minted server-side (service role), so this check is the
// gate: the listing's seller, the site admin, anyone for a free approved
// note, or a student with a paid purchase row for that listing.
export type NoteAttachmentEntitlementInput = {
  userId: string;
  isAdmin?: boolean;
  sellerId?: string | null;
  priceNaira?: number | null;
  reviewStatus?: string | null;
  hasPaidPurchase?: boolean;
};

export function isNoteAttachmentEntitled(input: NoteAttachmentEntitlementInput): boolean {
  if (!input.userId) return false;
  if (input.isAdmin) return true;
  if (input.sellerId && input.sellerId === input.userId) return true;
  if (input.hasPaidPurchase) return true;
  const status = (input.reviewStatus ?? "approved").toLowerCase();
  if (Number(input.priceNaira ?? 0) <= 0 && status === "approved") return true;
  return false;
}
