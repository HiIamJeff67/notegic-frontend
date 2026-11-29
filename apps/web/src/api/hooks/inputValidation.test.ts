import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import { mutationFnCreateBlockPack } from "@packages/api/invokers/blockPack.invoker";
import { useCreateBlockPack } from "@/api/hooks/blockPack.hook";
import { BlockPackLocalSimulator } from "@/api/local/simulators/blockPack.simulator";

const mockUseMutation = jest.fn(
  (options: { mutationFn: (request: unknown) => Promise<unknown> }) => options
);
jest.mock("@tanstack/react-query", () => ({
  useMutation: (options: never) => mockUseMutation(options),
}));
jest.mock("@packages/api/queryClient", () => ({ getQueryClient: jest.fn() }));
jest.mock("@packages/api/invokers/blockPack.invoker", () => ({
  mutationFnCreateBlockPack: jest.fn(),
}));
jest.mock(
  "@/api/functions/blockPack.serverFn",
  () => new Proxy({}, { get: () => jest.fn() })
);
jest.mock("@/api/local/synchronizers/blockPack.synchronizer", () => ({
  BlockPackLocalSynchronizer: {},
}));
jest.mock("@/api/local/simulators/blockPack.simulator", () => ({
  BlockPackLocalSimulator: { simulateCreateBlockPack: jest.fn() },
}));

const originalNavigator = Object.getOwnPropertyDescriptor(
  globalThis,
  "navigator"
);
const id = "09311e30-6adc-4979-84e1-2912dd200fa4";
const request = {
  body: {
    parentSubShelfId: id,
    name: "Fixture",
    icon: null,
    headerBackgroundURL: null,
  },
  affected: { rootShelfId: id, parentSubShelfId: id },
};
beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { onLine: false },
  });
});
afterEach(() => {
  if (originalNavigator)
    Object.defineProperty(globalThis, "navigator", originalNavigator);
  else Reflect.deleteProperty(globalThis, "navigator");
});

test("invalid offline input is translated and never reaches the queue or transport", async () => {
  useCreateBlockPack();
  const options = mockUseMutation.mock.calls[0][0];
  const invalid = { ...request, body: { ...request.body, name: " " } };
  let caught: unknown;
  try {
    await options.mutationFn(invalid);
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(NotegicValidationError);
  expect((caught as NotegicValidationError).getPresentation).toBe(
    "validation.nameRequired"
  );
  expect(
    BlockPackLocalSimulator.simulateCreateBlockPack
  ).not.toHaveBeenCalled();
  expect(mutationFnCreateBlockPack).not.toHaveBeenCalled();
  expect(invalid.body.name).toBe(" ");
});

test("valid offline input writes through the local simulator", async () => {
  useCreateBlockPack();
  const options = mockUseMutation.mock.calls[0][0];
  const response = (await options.mutationFn(request)) as { success: boolean };
  expect(response.success).toBe(true);
  expect(BlockPackLocalSimulator.simulateCreateBlockPack).toHaveBeenCalledWith(
    request
  );
  expect(mutationFnCreateBlockPack).not.toHaveBeenCalled();
});

test("failed local persistence rejects instead of reporting a created block pack", async () => {
  const error = new Error("SQLite write failed");
  jest
    .mocked(BlockPackLocalSimulator.simulateCreateBlockPack)
    .mockRejectedValueOnce(error);
  useCreateBlockPack();
  await expect(
    mockUseMutation.mock.calls[0][0].mutationFn(request)
  ).rejects.toBe(error);
  expect(mutationFnCreateBlockPack).not.toHaveBeenCalled();
});
