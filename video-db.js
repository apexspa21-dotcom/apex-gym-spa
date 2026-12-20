(function (global) {
  const DB_NAME = "apex_gym1_videos_db";
  const DB_VERSION = 1;
  const STORE_NAME = "video_blobs";

  const MAX_MEMORY_COPY_BYTES = 120 * 1024 * 1024;
  const urlCache = new Map();

  function inferMimeFromName(name) {
    const clean = String(name || "").split("?")[0].split("#")[0].toLowerCase();
    if (clean.endsWith(".webm")) return "video/webm";
    if (clean.endsWith(".ogg") || clean.endsWith(".ogv")) return "video/ogg";
    if (clean.endsWith(".mov") || clean.endsWith(".qt")) return "video/quicktime";
    if (clean.endsWith(".m4v")) return "video/x-m4v";
    if (clean.endsWith(".mp4")) return "video/mp4";
    return "";
  }

  function openDB() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(new Error("Bu tarayıcı yerel video depolamayı (IndexedDB) desteklemiyor."));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (e) {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = function (e) {
        resolve(e.target.result);
      };
      req.onerror = function () {
        reject(req.error || new Error("Video veritabanı açılamadı."));
      };
    });
  }

  /**
   * Saves the original untouched File/Blob directly in IndexedDB without any compression or re-encoding.
   * For files up to 120 MB, bytes are materialized into a standalone Blob so resetting the file input
   * or OS file handle revocation can never break playback later.
   */
  async function saveBlob(id, fileOrBlob) {
    const db = await openDB();
    const mime =
      (fileOrBlob && fileOrBlob.type) ||
      inferMimeFromName(fileOrBlob && fileOrBlob.name) ||
      "video/mp4";
    let blobToStore = fileOrBlob;
    if (fileOrBlob && typeof fileOrBlob.arrayBuffer === "function" && (fileOrBlob.size || 0) > 0 && fileOrBlob.size <= MAX_MEMORY_COPY_BYTES) {
      try {
        const buf = await fileOrBlob.arrayBuffer();
        blobToStore = new Blob([buf], { type: mime });
      } catch (e) {
        blobToStore = fileOrBlob;
      }
    }
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put({
        id,
        blob: blobToStore,
        type: mime,
        size: blobToStore.size || fileOrBlob.size || 0,
        savedAt: Date.now()
      });
      tx.oncomplete = function () {
        revokeUrl(id);
        resolve(true);
      };
      tx.onerror = function () {
        reject(tx.error || new Error("Video dosyası kaydedilemedi."));
      };
    });
  }

  async function getBlob(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = function () {
        resolve(req.result ? req.result.blob : null);
      };
      req.onerror = function () {
        reject(req.error || new Error("Video okunamadı."));
      };
    });
  }

  async function getObjectUrl(id, overrideMime) {
    const cacheKey = overrideMime ? `${id}::${overrideMime}` : id;
    if (urlCache.has(cacheKey)) return urlCache.get(cacheKey);
    const blob = await getBlob(id);
    if (!blob || !(blob instanceof Blob) || blob.size === 0) return null;
    const finalBlob = overrideMime && blob.type !== overrideMime ? blob.slice(0, blob.size, overrideMime) : blob;
    const objUrl = URL.createObjectURL(finalBlob);
    urlCache.set(cacheKey, objUrl);
    return objUrl;
  }

  function revokeUrl(id) {
    const prefix = id + "::";
    Array.from(urlCache.keys()).forEach((key) => {
      if (key === id || key.startsWith(prefix)) {
        try {
          URL.revokeObjectURL(urlCache.get(key));
        } catch (e) {}
        urlCache.delete(key);
      }
    });
  }

  async function deleteBlob(id) {
    revokeUrl(id);
    try {
      const db = await openDB();
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch (e) {
      return false;
    }
  }

  async function clearAllBlobs() {
    urlCache.forEach((u) => {
      try {
        URL.revokeObjectURL(u);
      } catch (e) {}
    });
    urlCache.clear();
    try {
      const db = await openDB();
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch (e) {
      return false;
    }
  }

  /**
   * Reads original width, height, and duration metadata directly from a video File without modifying it.
   */
  function probeVideoMetadata(fileOrUrl) {
    return new Promise((resolve) => {
      const vid = document.createElement("video");
      vid.preload = "metadata";
      vid.muted = true;
      const isFile = typeof fileOrUrl !== "string";
      const srcUrl = isFile ? URL.createObjectURL(fileOrUrl) : fileOrUrl;

      let settled = false;
      function done(meta) {
        if (settled) return;
        settled = true;
        if (isFile) {
          try {
            URL.revokeObjectURL(srcUrl);
          } catch (e) {}
        }
        resolve(meta);
      }

      const timer = setTimeout(() => done({ width: 0, height: 0, duration: 0, error: false, timedOut: true }), 4500);
      vid.onloadedmetadata = function () {
        clearTimeout(timer);
        done({
          width: vid.videoWidth || 0,
          height: vid.videoHeight || 0,
          duration: Number.isFinite(vid.duration) ? Math.round(vid.duration) : 0,
          error: false,
          timedOut: false
        });
      };
      vid.onerror = function () {
        clearTimeout(timer);
        done({ width: 0, height: 0, duration: 0, error: true, timedOut: false });
      };
      vid.src = srcUrl;
    });
  }

  function formatBytes(bytes) {
    const b = Number(bytes || 0);
    if (b <= 0) return "";
    if (b < 1024 * 1024) return Math.round(b / 1024) + " KB";
    return (b / (1024 * 1024)).toFixed(1) + " MB";
  }

  global.ApexVideoDB = {
    saveBlob,
    getBlob,
    getObjectUrl,
    deleteBlob,
    clearAllBlobs,
    probeVideoMetadata,
    inferMimeFromName,
    formatBytes
  };
})(window);
