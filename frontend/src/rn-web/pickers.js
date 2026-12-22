// expo-document-picker / expo-image-picker on the web: a hidden file <input>.
// Resolves to the expo shape { canceled, assets: [{ uri, name, mimeType, size, file }] }.
function pick({ accept = "*/*", multiple = false } = {}) {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = Array.isArray(accept) ? accept.join(",") : accept;
    input.multiple = multiple;
    input.style.display = "none";
    let done = false;
    input.onchange = () => {
      done = true;
      const files = [...(input.files || [])];
      input.remove();
      if (!files.length) return resolve({ canceled: true, assets: null });
      resolve({ canceled: false, assets: files.map((f) => ({ uri: URL.createObjectURL(f), name: f.name, mimeType: f.type, size: f.size, file: f, width: 0, height: 0 })) });
    };
    window.addEventListener("focus", () => setTimeout(() => { if (!done) { input.remove(); resolve({ canceled: true, assets: null }); } }, 800), { once: true });
    document.body.appendChild(input);
    input.click();
  });
}

export const getDocumentAsync = ({ type, multiple } = {}) => pick({ accept: type && !(Array.isArray(type) && type.includes("*/*")) ? type : "*/*", multiple });
export const launchImageLibraryAsync = ({ allowsMultipleSelection } = {}) => pick({ accept: "image/*", multiple: !!allowsMultipleSelection });
export const launchCameraAsync = launchImageLibraryAsync;
export const requestMediaLibraryPermissionsAsync = async () => ({ granted: true, status: "granted" });
export const requestCameraPermissionsAsync = requestMediaLibraryPermissionsAsync;
export const MediaTypeOptions = { Images: "Images", All: "All", Videos: "Videos" };
