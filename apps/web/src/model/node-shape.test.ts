import { describe, expect, it } from "vitest";
import { shapeOf } from "./node-shape";

describe("shapeOf", () => {
  it("draws storage as a cylinder, a Queue as a pill and the rest as a rounded rectangle", () => {
    expect(shapeOf("database")).toBe("cylinder");
    expect(shapeOf("object-storage")).toBe("cylinder");
    expect(shapeOf("queue")).toBe("pill");
    expect(shapeOf("service")).toBe("rounded");
    expect(shapeOf("client")).toBe("rounded");
  });
});
