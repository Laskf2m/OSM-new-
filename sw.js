// gerado no build (vite.config.ts)
const CACHE = 'mse-mxkh9qxf';
const FILES = ["./","index.html","assets/index-CtM2hiZ1.js","assets/ad-B18i8NGa.svg","assets/af-C77Rf6cE.svg","assets/afu-Bu_ztLzJ.svg","assets/arab-Cjt9bToQ.svg","assets/as-Dekqy8Of.svg","assets/aw-W0PWLK5p.svg","assets/barlow-condensed-latin-400-normal-BXL2z6Kg.woff","assets/barlow-condensed-latin-400-normal-Dc2u_eUW.woff2","assets/barlow-condensed-latin-600-normal-BFJEwTuo.woff","assets/barlow-condensed-latin-600-normal-DepVgxBB.woff2","assets/barlow-condensed-latin-700-normal-Dmwat-ge.woff","assets/barlow-condensed-latin-700-normal-v1xN8_Wq.woff2","assets/barlow-condensed-latin-ext-400-normal-DN7qpd_C.woff","assets/barlow-condensed-latin-ext-400-normal-DPMBkgfB.woff2","assets/barlow-condensed-latin-ext-600-normal-18ESti3H.woff2","assets/barlow-condensed-latin-ext-600-normal-Clv9cIcR.woff","assets/barlow-condensed-latin-ext-700-normal-BIHFfxf0.woff","assets/barlow-condensed-latin-ext-700-normal-CwuXbfVR.woff2","assets/barlow-condensed-vietnamese-400-normal-BHpO_q_4.woff","assets/barlow-condensed-vietnamese-400-normal-Dq9fsqrz.woff2","assets/barlow-condensed-vietnamese-600-normal-A5AYRdjN.woff2","assets/barlow-condensed-vietnamese-600-normal-CNlPk46_.woff","assets/barlow-condensed-vietnamese-700-normal-DYeBwlKR.woff2","assets/barlow-condensed-vietnamese-700-normal-DhIzd8Tb.woff","assets/bm-C-Uo7TIu.svg","assets/bn-B6T3O78g.svg","assets/bo-Ccz2juKT.svg","assets/br-Cu5YU29T.svg","assets/bt-BTo4qm10.svg","assets/bz-Bazm8hg9.svg","assets/cy-bZuP8hmf.svg","assets/dg-C4HW5Ov8.svg","assets/dm-CjdkOM-1.svg","assets/do-Bgu4NyvR.svg","assets/eac-BXmc2Jqx.svg","assets/ec-Qg4c85LB.svg","assets/eg-DWKglSv0.svg","assets/es-DM_SGAjt.svg","assets/es-ga-D9xG2hYr.svg","assets/fj-D00aJn0c.svg","assets/fk-BKutaBt7.svg","assets/gb-nir-Df2Hfisy.svg","assets/gb-wls-Bxz9hxvX.svg","assets/gq-Cag8QTk2.svg","assets/gs-Dz4vQGLD.svg","assets/gt-CmKUpfVf.svg","assets/gu-BTC0EoAN.svg","assets/hr-CzZ4RC62.svg","assets/ht-DIMg4gti.svg","assets/im--VPIqfkF.svg","assets/index-Dh4PFEjM.css","assets/io-C7LoLp7R.svg","assets/ir-cCIgaNf6.svg","assets/je-Cos0Mz7d.svg","assets/kg-BsBCXaBh.svg","assets/kh-BeWfuE30.svg","assets/ki-p_fAQGbS.svg","assets/ky-YQ9H94z9.svg","assets/kz-CwKXYZ8s.svg","assets/li-CHdhvNcr.svg","assets/lk-DUkgV9Tq.svg","assets/md-CG8EiUGa.svg","assets/me-Cv4Gwqah.svg","assets/mp-BfEjiFY-.svg","assets/ms-iIGORsnm.svg","assets/mt-YqzKx9xl.svg","assets/mx-Cc8Ccfe8.svg","assets/nf-Dl00mlk2.svg","assets/ni-Dzhm48MY.svg","assets/om-CWX42N_4.svg","assets/pn-CwIXP4J_.svg","assets/pt-20-DVopQ5YZ.svg","assets/pt-DZ2ADgIR.svg","assets/py-mNzh0mZC.svg","assets/rs-BfwKwXtn.svg","assets/sa-Dh79zbT9.svg","assets/sh-ac-vyTZ8O_Z.svg","assets/sh-hl-BiYQnbP6.svg","assets/sh-ta-CygemMWL.svg","assets/sm-DGBIRFB_.svg","assets/sv-CJIHhYwF.svg","assets/sx-nDhIaDNb.svg","assets/sz-qxMwa2gs.svg","assets/tc-BIs3WPKy.svg","assets/tm-C_WSgUcv.svg","assets/un-Bqg4Cbbh.svg","assets/va-BbxOyIuJ.svg","assets/vg-ebw-x8PQ.svg","assets/vi-BC_zcciE.svg","assets/xk-BboSMhyM.svg","assets/zm-BmsW91ne.svg","assets/zw-U0m7oJ5e.svg","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon.svg","icons/maskable-512.png","manifest.webmanifest"];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./')).then((hit) => hit || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
    const copy = res.clone();
    if (res.ok) caches.open(CACHE).then((c) => c.put(req, copy));
    return res;
  })));
});
