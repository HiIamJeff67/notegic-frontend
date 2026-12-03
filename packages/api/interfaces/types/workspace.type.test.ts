import { CreateRootShelfRequestSchema } from "@api/interfaces/rootShelf.interface";
import { ShelfNameSchema } from "@api/interfaces/types/workspace.type";

test.each([
  "/",
  "\\",
  ":",
  "*",
  "?",
  '"',
  "<",
  ">",
  "|",
])("rejects shelf names containing %s", character => {
  expect(ShelfNameSchema.safeParse(`Hello ${character}`).success).toBe(false);
});

test("allows punctuation not forbidden by the backend shelf-name rule", () => {
  expect(ShelfNameSchema.parse("Hello !")).toBe("Hello !");
});

test("rejects backend-forbidden shelf names before transport", () => {
  expect(
    CreateRootShelfRequestSchema.safeParse({ body: { name: "Hello ?" } })
      .success
  ).toBe(false);
});
