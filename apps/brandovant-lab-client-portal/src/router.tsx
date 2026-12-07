import { createZiteRouter } from 'zitejs/start';
import { routeTree } from './routeTree.gen';
import { LoadingPanel, RouteLoadError } from './components/LoadState';

export function getRouter() {
  const router = createZiteRouter({
    routeTree,
    defaultPreload: 'intent',
    defaultPendingMs: 150,
    defaultPendingMinMs: 0,
    defaultPendingComponent: LoadingPanel,
    defaultErrorComponent: RouteLoadError,
  });
  const queries = router.options.context!.queryClient;
  const defaults = queries.getDefaultOptions();
  queries.setDefaultOptions({ ...defaults, queries: { ...defaults.queries, retry: false } });
  return router;
}
