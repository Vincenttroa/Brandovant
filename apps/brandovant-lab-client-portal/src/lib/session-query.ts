import { queryOptions } from '@tanstack/react-query';
import { getMe } from './auth.functions';

export const sessionQuery = queryOptions({
  queryKey: ['session', 'current-user'],
  queryFn: () => getMe(),
  staleTime: 15_000,
  retry: false,
});
