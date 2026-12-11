import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteAvatarFrame, getAvatarFrames, putAvatarFrame } from '@/features/auth/api/authApi';
import { applyUpdatedProfile } from '@/features/auth/utils/profileCache';
import type { AvatarFrameId } from '@/shared/components/AvatarFrameRing';
import { queryKeys } from '@/shared/hooks/queryKeys';

export function useAvatarFrames() {
  return useQuery({ queryKey: queryKeys.auth.avatarFrames, queryFn: getAvatarFrames });
}

export function useChooseAvatarFrame() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (frame: AvatarFrameId | null) =>
      frame ? putAvatarFrame(frame) : deleteAvatarFrame(),
    onSuccess: (profile) => {
      applyUpdatedProfile(queryClient, profile);
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.avatarFrames });
    },
  });
}
