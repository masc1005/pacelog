import mongoose from "mongoose";

// Use only for server-built filters; user input must be validated before being added.
export function trustedFilter<T extends object>(filter: T): T {
  const trustOperators = (value: unknown, isRoot = false): void => {
    if (Array.isArray(value)) {
      value.forEach((item) => trustOperators(item));
      return;
    }
    if (value === null || typeof value !== "object" || value instanceof Date) {
      return;
    }

    const record = value as Record<string, unknown>;
    Object.values(record).forEach((item) => trustOperators(item));
    if (!isRoot && Object.keys(record).some((key) => key.startsWith("$"))) {
      mongoose.trusted(record);
    }
  };

  const copy = { ...filter };
  trustOperators(copy, true);
  return copy;
}
