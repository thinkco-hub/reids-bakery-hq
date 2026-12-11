interface NextRecordIdOptions {
  /** Digits to pad the number to; 0 leaves it unpadded. */
  width?: number;
  /** Text between the prefix and the number; "" joins them. */
  separator?: string;
  /** Lowest number to allocate when the collection is empty. */
  floor?: number;
}

/** The next number for a record family, derived from the highest existing
 *  suffix so a deleted record cannot hand its number to a new one. */
export function nextRecordId(
  prefix: string,
  existingIds: readonly string[],
  { width = 0, separator = "-", floor = 1 }: NextRecordIdOptions = {}
): string {
  const pattern = new RegExp(`^${prefix}${separator}(\\d+)$`);
  const highest = existingIds.reduce((max, id) => {
    const match = pattern.exec(id);
    return match ? Math.max(max, Number(match[1])) : max;
  }, floor - 1);
  return `${prefix}${separator}${String(highest + 1).padStart(width, "0")}`;
}
