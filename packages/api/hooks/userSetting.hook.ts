import type { UpdateMySettingRequest } from "@api/interfaces/userSetting.interface";
import { mutationFnUpdateMySetting } from "@api/invokers/userSetting.invoker";
import { getQueryClient } from "@api/queryClient";
import { queryKeys } from "@api/queryKeys";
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
