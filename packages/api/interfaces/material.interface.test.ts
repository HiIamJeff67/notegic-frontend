import {
  CreateMyMaterialRequestSchema,
  HardDeleteMyMaterialsByIdsRequestSchema,
} from "@packages/api/interfaces/material.interface";

const materialIds = Array.from(
  { length: 1025 },
  (_, index) =>
    `${index.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`
);

test("material create retains an optional local ID and rejects invalid IDs", () => {
  const request = {
    body: {
      id: materialIds[0],
      parentSubShelfId: materialIds[1],
      name: "Note",
    },
    affected: { rootShelfId: materialIds[2], parentSubShelfId: materialIds[1] },
  };
  expect(CreateMyMaterialRequestSchema.parse(request).body.id).toBe(
    materialIds[0]
  );
  expect(
    CreateMyMaterialRequestSchema.safeParse({
      ...request,
      body: { ...request.body, id: "invalid" },
    }).success
  ).toBe(false);
});

describe("Material hard-delete request", () => {
  it.each([1, 1024])("accepts %s distinct material IDs", count => {
    expect(
      HardDeleteMyMaterialsByIdsRequestSchema.safeParse({
        body: { materialIds: materialIds.slice(0, count) },
      }).success
    ).toBe(true);
  });

  it.each([
    { name: "empty", ids: [] },
    { name: "duplicates", ids: [materialIds[0], materialIds[0]] },
    { name: "over limit", ids: materialIds },
    { name: "malformed UUID", ids: ["not-a-uuid"] },
    { name: "zero UUID", ids: ["00000000-0000-0000-0000-000000000000"] },
  ])("rejects $name before transport", ({ ids }) => {
    expect(
      HardDeleteMyMaterialsByIdsRequestSchema.safeParse({
        body: { materialIds: ids },
      }).success
    ).toBe(false);
  });
});
