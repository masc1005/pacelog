import { afterEach, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { trustedFilter } from "./trustedFilter.js";

describe("trustedFilter", () => {
  let previousSanitizeFilter: boolean | undefined;

  beforeEach(() => {
    previousSanitizeFilter = mongoose.get("sanitizeFilter");
    mongoose.set("sanitizeFilter", true);
  });

  afterEach(() => {
    mongoose.set("sanitizeFilter", previousSanitizeFilter ?? false);
  });

  it("preserves intentional operators in server-built nested filters", () => {
    const filter = trustedFilter({
      status: { $in: ["active", "paused"] },
      $or: [{ status: "active" }, { updatedAt: { $gte: new Date(0) } }],
    });

    const sanitized = mongoose.sanitizeFilter(filter);
    expect(sanitized.status?.$in).toEqual(["active", "paused"]);
    expect(sanitized.$or?.[1]?.updatedAt?.$gte).toEqual(new Date(0));
  });

  it("continues sanitizing untrusted operators", () => {
    expect(mongoose.sanitizeFilter({ status: { $in: ["active"] } })).toEqual({
      status: { $eq: { $in: ["active"] } },
    });
  });
});
