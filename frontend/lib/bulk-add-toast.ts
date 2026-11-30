export type BulkAddToast = {
  type: "success" | "error";
  message: string;
};

export function displayScannedItemName(name: string): string {
  if (!name) return name;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/**
 * One inventory toast for a receipt "Confirm & Add All".
 * 1 item: "Added X to inventory"
 * 2+ items: "Added X and N more to inventory"
 * Failures are folded into the same error toast.
 */
export function bulkAddInventoryToast(
  addedNames: string[],
  failedNames: string[] = [],
): BulkAddToast | null {
  const addedCount = addedNames.length;
  const first = addedNames[0];
  const addedText =
    addedCount === 0
      ? null
      : addedCount === 1
        ? `Added ${first} to inventory`
        : `Added ${first} and ${addedCount - 1} more to inventory`;

  if (failedNames.length === 0) {
    return addedText ? { type: "success", message: addedText } : null;
  }

  const failedText = `Couldn't add: ${failedNames.join(", ")}`;
  if (addedText) {
    return { type: "error", message: `${addedText}. ${failedText}` };
  }
  return { type: "error", message: failedText };
}
