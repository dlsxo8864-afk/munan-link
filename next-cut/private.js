const keyText = new URLSearchParams(location.hash.slice(1)).get("k") || "";
let key, manifest, catalogPromise;
const pending = new Map();

async function decrypt(file) {
  if (!/^[a-f0-9]{48}\.bin$|^catalog\.bin$/.test(file)) throw new Error("파일 주소 오류");
  const response = await fetch(new URL("./" + file, import.meta.url), {
    cache: file === "catalog.bin" ? "no-store" : "default",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok) throw new Error("검수 파일을 받을 수 없습니다.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  return crypto.subtle.decrypt({name: "AES-GCM", iv: bytes.subarray(0, 12)}, key, bytes.subarray(12));
}

export function readCatalog() {
  if (catalogPromise) return catalogPromise;
  catalogPromise = (async () => {
    if (!/^[\w-]{43}$/.test(keyText)) throw new Error("받은 검수 링크를 끝까지 열어 주세요.");
    const binary = atob(keyText.replace(/-/g, "+").replace(/_/g, "/") + "=");
    key = await crypto.subtle.importKey("raw", Uint8Array.from(binary, c => c.charCodeAt(0)),
      "AES-GCM", false, ["decrypt"]);
    try {
      manifest = JSON.parse(new TextDecoder().decode(await decrypt("catalog.bin")));
    } catch {
      throw new Error("검수 자료를 열 수 없습니다. 받은 링크를 다시 열어 주세요.");
    }
    return manifest.catalog;
  })();
  return catalogPromise;
}

export async function readAsset(id) {
  await readCatalog();
  if (!pending.has(id)) {
    const asset = manifest.assets[id];
    if (!asset) throw new Error("이 파일을 찾을 수 없습니다.");
    pending.set(id, decrypt(asset.file)
      .then(bytes => URL.createObjectURL(new Blob([bytes], {type: asset.type})))
      .catch(error => { pending.delete(id); throw error; }));
  }
  return pending.get(id);
}
