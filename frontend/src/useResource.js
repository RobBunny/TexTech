import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";

// Keying results to their request prevents old profiles/results from appearing
// while a new page loads. Mutations also invalidate any pending stale read.
export function useResource(path, missingStatus = null) {
  const [attempt, setAttempt] = useState(0);
  const key = `${path}:${attempt}`;
  const [state, setState] = useState({ key: null, data: null, error: "" });
  const generation = useRef(0);
  useEffect(() => {
    const controller = new AbortController();
    const version = ++generation.current;
    api(path, { signal: controller.signal }).then(data => {
      if (version === generation.current) setState({ key, data, error: "" });
    }).catch(failure => {
      if (failure.name !== "AbortError" && version === generation.current) {
        setState({ key, data: null, error: failure.status === missingStatus ? "" : failure.message });
      }
    });
    return () => controller.abort();
  }, [path, key, missingStatus]);
  const setData = useCallback(data => {
    generation.current += 1;
    setState({ key, data, error: "" });
  }, [key]);
  const reload = useCallback(() => setAttempt(value => value + 1), []);
  const loading = state.key !== key;
  return { data: loading ? null : state.data, error: loading ? "" : state.error, loading, setData, reload };
}
