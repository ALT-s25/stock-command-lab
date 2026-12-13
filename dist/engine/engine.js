/* Native C++ execution adapter. All algorithm work runs in the bundled WASM. */
(function () {
  const entry = document.currentScript;
  const base = new URL('.', entry ? entry.src : document.baseURI);
  const ready = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('core.js', base).href;
    script.onload = async () => {
      try {
        if (typeof window.StockCore !== 'function') throw new Error('原生算法模块未加载');
        const core = await window.StockCore({ locateFile: file => new URL(file, base).href });
        resolve(core);
      } catch (error) { reject(error); }
    };
    script.onerror = () => reject(new Error('无法加载 C++ 算法模块，请刷新重试'));
    document.head.appendChild(script);
  });
  // Keep module initialization errors observable through run(), without an
  // unhandled rejection if the visitor stays on the market page.
  ready.catch(() => {});
  window.NativeEngine = {
    ready,
    backend: 'C++ / WebAssembly',
    async run(request) {
      const core = await ready;
      const result = JSON.parse(core.ccall('run_json', 'string', ['string'], [JSON.stringify(request)]));
      if (result.error) throw new Error(result.error);
      return result;
    }
  };
})();
