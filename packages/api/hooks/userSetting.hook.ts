import type { UpdateMySettingRequest } from "@packages/api/interfaces/userSetting.interface";
import { mutationFnUpdateMySetting } from "@packages/api/invokers/userSetting.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { queryKeys } from "@packages/api/queryKeys";
import { useMutation } from "@tanstack/react-query";

export const useUpdateMySetting = (
  func: Parameters<typeof mutationFnUpdateMySetting>[1]
) => {
  const queryClient = getQueryClient();

  return useMutation({
    mutationFn: (request: UpdateMySettingRequest) =>
      mutationFnUpdateMySetting(request, func),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.userSetting.all(),
      });
    },
  });
};
