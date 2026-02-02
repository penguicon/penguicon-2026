/**
 * Photo Utilities
 * - createDataUrl(file, { maxDim, targetChars }) => Promise<string>
 * - isDataUrl(str)
 * - isHttpUrl(str)
 */
(function(global){
  function isDataUrl(str){ return typeof str === 'string' && /^data:/i.test(str); }
  function isHttpUrl(str){ return typeof str === 'string' && /^https?:\/\//i.test(str); }

  async function createDataUrl(file, opts = {}){
    const maxDim = opts.maxDim || 512;
    const targetChars = opts.targetChars || 90000;

    const dataURL = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    // Decode into image
    const img = new Image();
    const src = dataURL;
    const result = await new Promise((resolve, reject) => {
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        let { width, height } = img;
        const scale = Math.min(1, maxDim / Math.max(width, height));
        width = Math.round(width * scale);
        height = Math.round(height * scale);
        canvas.width = width; canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);

        const qualities = [0.8, 0.7, 0.6, 0.5];
        for (const q of qualities) {
          const out = canvas.toDataURL('image/jpeg', q);
          if (out.length <= targetChars) return resolve(out);
        }
        resolve(canvas.toDataURL('image/jpeg', 0.5));
      };
      img.onerror = reject;
      img.src = src;
    });
    return result;
  }

  const api = { createDataUrl, isDataUrl, isHttpUrl };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    global.PhotoUtils = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);

