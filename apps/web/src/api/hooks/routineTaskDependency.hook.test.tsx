import type {
  UpdateRoutineTaskGraphByRoutineIdRequest,
  UpdateRoutineTaskGraphByRoutineIdResponse,
} from "@packages/api/interfaces/routineTaskDependency.interface";
import { createQueryClient } from "@packages/api/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderToString } from "react-dom/server";
import { useUpdateRoutineTaskGraphByRoutineId } from "@/api/hooks/routineTaskDependency.hook";

jest.mock("@/api/functions/routineTaskDependency.serverFn", () => ({}));
jest.mock("@/api/local/db", () => ({ localDB: {} }));
jest.mock("@/api/local/simulators/routineTaskDependency.simulator", () => ({
  RoutineTaskDependencyLocalSimulator: {},
}));
jest.mock(
  "@/api/local/synchronizers/routineTaskDependency.synchronizer",
  () => ({
    RoutineTaskDependencyLocalSynchronizer: {},
  })
);

const request = {
  param: { routineId: "11111111-1111-4111-8111-111111111111" },
  body: {
    expectedDefinitionVersion: 1,
    tasks: { creates: [], updates: [], deletes: [] },
    dependencies: { creates: [], updates: [], deletes: [] },
  },
} satisfies UpdateRoutineTaskGraphByRoutineIdRequest;

const response = {
  success: true,
  data: {
    definitionVersion: 2,
    tasks: [],
    dependencies: [],
    updatedAt: new Date("2026-11-28T00:00:00.000Z"),
  },
  exception: null,
} satisfies UpdateRoutineTaskGraphByRoutineIdResponse;

const renderMutation = (
  func: Parameters<typeof useUpdateRoutineTaskGraphByRoutineId>[0],
  online: () => boolean
) => {
  let mutate!: ReturnType<
    typeof useUpdateRoutineTaskGraphByRoutineId
  >["mutateAsync"];

  function Probe() {
    mutate = useUpdateRoutineTaskGraphByRoutineId(func, online).mutateAsync;
    return null;
  }

  renderToString(
    <QueryClientProvider client={createQueryClient()}>
      <Probe />
    </QueryClientProvider>
  );

  return mutate;
};

test("sends a confirmed graph through the app's remote function", async () => {
  const func = jest.fn(async () => response);
  const mutate = renderMutation(func, () => true);

  await expect(mutate(request)).resolves.toEqual(response);
  expect(func).toHaveBeenCalledWith(request);
});

test("does not call the remote function while offline", async () => {
  const func = jest.fn(async () => response);
  const mutate = renderMutation(func, () => false);

  await expect(mutate(request)).rejects.toMatchObject({
    name: "FetchError",
    unWrap: { status: 502 },
  });
  expect(func).not.toHaveBeenCalled();
});

test("does not retry a rejected graph update", async () => {
  const failure = new Error("The graph changed remotely");
  const func = jest.fn(async () => {
    throw failure;
  });
  const mutate = renderMutation(func, () => true);

  await expect(mutate(request)).rejects.toBe(failure);
  expect(func).toHaveBeenCalledTimes(1);
});
