// expo-file-system / expo-sharing: native only. On the web, utils/admin/downloadBlob
// takes its Blob + <a download> branch, so these are never reached.
export const cacheDirectory = "";
export const documentDirectory = "";
export const EncodingType = { Base64: "base64", UTF8: "utf8" };
export const writeAsStringAsync = async () => {};
export const isAvailableAsync = async () => false;
export const shareAsync = async () => {};
