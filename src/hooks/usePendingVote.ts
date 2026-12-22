import { useState } from 'react';
import type { VoteAction } from '@/components/LikeButton';

/**
 * 正在等接口确认的那一票。按内容记录，列表复用同一个按钮时互不影响。
 * 赞同和反对放在一起时共用一份，一个在等待，另一个也按预期结果显示。
 */
export function usePendingVote(type: string, id: string | number) {
  const key = `${type}:${id}`;
  const [pending, setPending] = useState<Readonly<Record<string, number>>>({});
  return {
    pendingVote: pending[key] as number | undefined,
    /** 请求发出时给出预期结果，结束后给出 null。 */
    onPendingChange: (voted: number | null) =>
      setPending(({ [key]: _, ...others }) =>
        voted === null ? others : { ...others, [key]: voted },
      ),
  };
}

/** 等待接口时先显示的状态。 */
export function getExpectedVote(voted: number, action?: VoteAction) {
  if (!action?.pending) return voted;
  return action.target ?? (voted === 1 ? 0 : 1);
}
