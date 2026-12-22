// @react-native-async-storage/async-storage on localStorage.
const ls = () => { try { return window.localStorage; } catch { return null; } };
const AsyncStorage = {
  getItem: async (k) => ls()?.getItem(k) ?? null,
  setItem: async (k, v) => { ls()?.setItem(k, v); },
  removeItem: async (k) => { ls()?.removeItem(k); },
  mergeItem: async (k, v) => { const o = JSON.parse(ls()?.getItem(k) || "{}"); ls()?.setItem(k, JSON.stringify({ ...o, ...JSON.parse(v) })); },
  clear: async () => { ls()?.clear(); },
  getAllKeys: async () => Object.keys(ls() || {}),
  multiGet: async (keys) => keys.map((k) => [k, ls()?.getItem(k) ?? null]),
  multiSet: async (pairs) => { pairs.forEach(([k, v]) => ls()?.setItem(k, v)); },
  multiRemove: async (keys) => { keys.forEach((k) => ls()?.removeItem(k)); },
};
export default AsyncStorage;
