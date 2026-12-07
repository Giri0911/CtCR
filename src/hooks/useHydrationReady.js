import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export function useHydrationReady() {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}
