import { useSyncExternalStore } from "react";

export type Route =
  | { page: "life" }
  | { page: "area"; area: string; gauge?: string }
  | { page: "rating" };

export const link = {
  life: "#/",
  rating: "#/hodnoceni",
  area: (area: string, gauge?: string) => `#/oblast/${area}${gauge ? `/${gauge}` : ""}`,
};

function read(hash: string): Route {
  const [page, area, gauge] = hash.replace(/^#\/?/, "").split("/");
  if (page === "oblast" && area) return { page: "area", area, gauge };
  if (page === "hodnoceni") return { page: "rating" };
  return { page: "life" };
}

const subscribe = (onChange: () => void) => {
  addEventListener("hashchange", onChange);
  return () => removeEventListener("hashchange", onChange);
};

export const useRoute = (): Route => read(useSyncExternalStore(subscribe, () => location.hash));

export const go = (to: string) => {
  location.hash = to;
};
