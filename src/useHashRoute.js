import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeQuery, parseRoute, paths, routeHref } from './routes.js';

export default function useHashRoute() {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  const current = useRef(route);
  const visited = useRef({});
  const publish = useCallback(next => {
    current.current = next;
    visited.current[next.path] = next.query;
    if (next.path === paths.depthChartDetail) visited.current[paths.depthCharts] = normalizeQuery(paths.depthCharts, next.query);
    setRoute(next);
  }, []);
  const write = useCallback((path, query, replace = false) => {
    const hash = routeHref(path, query);
    if (hash !== window.location.hash) window.history[replace ? 'replaceState' : 'pushState'](null, '', hash);
    publish(parseRoute(hash));
  }, [publish]);
  useEffect(() => {
    const sync = () => {
      const next = parseRoute(window.location.hash);
      const canonical = routeHref(next.path, next.query);
      if (canonical !== window.location.hash) window.history.replaceState(null, '', canonical);
      publish(next);
    };
    sync();
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => { window.removeEventListener('hashchange', sync); window.removeEventListener('popstate', sync); };
  }, [publish]);
  const navigate = useCallback((path, query) => write(path, query ?? visited.current[path] ?? {}), [write]);
  const origin = route.path;
  const changeQuery = useCallback((patch, { replace = false } = {}) => {
    // A start/retry may finish after this page unmounts. It must not rewrite another page's URL.
    if (current.current.path === origin) write(origin, { ...current.current.query, ...patch }, replace);
  }, [origin, write]);
  const href = path => routeHref(path, visited.current[path] ?? {});
  return { ...route, navigate, changeQuery, href };
}
