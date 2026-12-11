import { describe, expect, it } from "vitest";
import { nextRecordId } from "./ids";

describe("nextRecordId", () => {
  it("continues after the highest number, not the count", () => {
    expect(nextRecordId("EXP", ["EXP-0001", "EXP-0003"], { width: 4 })).toBe("EXP-0004");
  });

  it("keeps the order display floor when the collection is empty", () => {
    expect(nextRecordId("#", [], { separator: "", floor: 1048 })).toBe("#1048");
  });

  it("ignores ids that belong to another prefix", () => {
    expect(nextRecordId("REC", ["B-101", "L-044"], { width: 2 })).toBe("REC-01");
  });

  it("pads to the width and rolls past it", () => {
    expect(nextRecordId("ING", ["ING-09"], { width: 2 })).toBe("ING-10");
    expect(nextRecordId("CL", [], { width: 3 })).toBe("CL-001");
  });
});
