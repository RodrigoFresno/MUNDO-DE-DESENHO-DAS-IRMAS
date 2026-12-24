/* Mundo de Desenho das Irmãs — resolvedor de assets embutidos, sob demanda.
   O pacote texto (GitHub) não tem arquivos binários: imagens, vozes e a
   fonte vivem em base64 nos dados-*.js. O jogo pede os caminhos de sempre
   (assets/game/..., assets/voz/...); aqui o pacote certo baixa na hora e
   o pedido é respondido com um blob: — XHR do Phaser, <img>, <audio>
   (com play() esperando o pacote chegar) e fetch. O base64 é liberado
   depois de decodificar, pra não segurar os bytes duas vezes na memória. */
(function () {
  'use strict';
  var ASSETS = window.__MUNDO_ASSETS__ || (window.__MUNDO_ASSETS__ = {});
  var MANIFEST = window.__MUNDO_MANIFEST__ || {};
  var MIME = {
    webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    gif: 'image/gif', svg: 'image/svg+xml', mp3: 'audio/mpeg', wav: 'audio/wav',
    ttf: 'font/ttf', json: 'application/json', txt: 'text/plain'
  };
  var KEY2CHUNK = {};
  Object.keys(MANIFEST).forEach(function (chunk) {
    MANIFEST[chunk].forEach(function (key) { KEY2CHUNK[key] = chunk; });
  });
  var blobCache = {};
  var urlCache = {};
  var chunkPromises = {};
  var pendingSrc = []; /* {key, apply} de <img>/<source> esperando o pacote */

  function extOf(path) {
    var m = /\.([a-z0-9]+)$/i.exec(path || '');
    return m ? m[1].toLowerCase() : '';
  }
  /* Normaliza o caminho pedido para a chave do asset, ou null. */
  function keyFor(path) {
    if (!path || typeof path !== 'string') { return null; }
    if (/^(data:|blob:|javascript:|#)/i.test(path)) { return null; }
    var p = path.split('#')[0].split('?')[0];
    try { p = decodeURIComponent(p); } catch (e) {}
    if (/^https?:\/\//i.test(p)) {
      try { p = new URL(p).pathname; } catch (e) { return null; }
    }
    p = p.replace(/^\/+/, '').replace(/^(\.\.\/|\.\/)+/, '');
    while (p) {
      if (KEY2CHUNK[p]) { return p; }
      var i = p.indexOf('/');
      if (i < 0) { return null; }
      p = p.slice(i + 1);
    }
    return null;
  }

  function blobFor(key) {
    if (blobCache[key]) { return blobCache[key]; }
    var b64 = ASSETS[key];
    if (!b64) { return null; }
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) { bytes[i] = bin.charCodeAt(i); }
    var blob = new Blob([bytes], { type: MIME[extOf(key)] || 'application/octet-stream' });
    blobCache[key] = blob;
    delete ASSETS[key]; /* o blob já guarda os bytes */
    return blob;
  }
  function urlForKey(key) {
    if (!urlCache[key]) {
      var blob = blobFor(key);
      if (!blob) { return null; }
      urlCache[key] = URL.createObjectURL(blob);
    }
    return urlCache[key];
  }

  function ensureChunk(chunk) {
    if (!chunk) { return Promise.resolve(); }
    if (chunkPromises[chunk]) { return chunkPromises[chunk]; }
    var keys = MANIFEST[chunk] || [];
    if (keys.length && (ASSETS[keys[0]] || blobCache[keys[0]])) {
      chunkPromises[chunk] = Promise.resolve(); /* core já veio no index.html */
      return chunkPromises[chunk];
    }
    chunkPromises[chunk] = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = chunk;
      script.onload = function () { flushPendingSrc(); resolve(); };
      script.onerror = function () {
        chunkPromises[chunk] = null; /* tenta de novo depois */
        reject(new Error(chunk));
      };
      document.head.appendChild(script);
    });
    return chunkPromises[chunk];
  }
  function ensureKey(key) { return ensureChunk(KEY2CHUNK[key]); }
  function flushPendingSrc() {
    for (var i = pendingSrc.length - 1; i >= 0; i--) {
      var u = urlForKey(pendingSrc[i].key);
      if (u) { pendingSrc.splice(i, 1)[0].apply(u); }
    }
  }

  /* Fonte + retratinhos das irmãs (CSS do index.html, via blob:) */
  function injectCoreCss() {
    var font = urlForKey('assets/game/schoolbell.ttf');
    var sisters = urlForKey('assets/game/sisters-v4.webp');
    if (!font && !sisters) { return; }
    var style = document.createElement('style');
    style.textContent =
      (font ? '@font-face{font-family:"Schoolbell";src:url("' + font + '") format("truetype");font-display:swap;}' : '') +
      (sisters ? '.portrait{background-image:url("' + sisters + '");}' : '');
    document.head.appendChild(style);
  }
  injectCoreCss();

  /* ---- <img>/<source> src: espera o pacote se precisar ---- */
  function interceptSrc(proto, isMedia) {
    if (!proto) { return; }
    var desc = Object.getOwnPropertyDescriptor(proto, 'src');
    if (!desc || !desc.set || !desc.configurable) { return; }
    Object.defineProperty(proto, 'src', {
      configurable: true,
      enumerable: desc.enumerable,
      get: desc.get,
      set: function (value) {
        var key = keyFor(value);
        if (!key) {
          if (isMedia) { pendingMedia.delete(this); }
          desc.set.call(this, value);
          return;
        }
        var u = urlForKey(key);
        if (u) {
          if (isMedia) { pendingMedia.delete(this); }
          desc.set.call(this, u);
          return;
        }
        /* sem src até o pacote chegar: o caminho original daria 404 */
        if (isMedia) {
          pendingMedia.set(this, { key: key, cancelled: false });
        } else {
          var el = this;
          pendingSrc.push({ key: key, apply: function (url) { desc.set.call(el, url); } });
        }
        ensureKey(key).catch(function () {});
      }
    });
  }
  var pendingMedia = new Map(); /* elemento -> {key, cancelled} */
  interceptSrc(window.HTMLImageElement && HTMLImageElement.prototype, false);
  interceptSrc(window.HTMLSourceElement && HTMLSourceElement.prototype, false);
  interceptSrc(window.HTMLMediaElement && HTMLMediaElement.prototype, true);

  var origSetAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    if ((name === 'src' || name === 'poster') && typeof value === 'string') {
      var key = keyFor(value);
      if (key) {
        var u = urlForKey(key);
        if (u) { value = u; }
        else {
          var el = this;
          pendingSrc.push({ key: key, apply: function (url) { origSetAttribute.call(el, name, url); } });
          ensureKey(key).catch(function () {});
          return;
        }
      }
    }
    return origSetAttribute.call(this, name, value);
  };

  /* ---- <audio>: play()/load() esperam o pacote da fala chegar ---- */
  if (window.HTMLMediaElement) {
    var mediaProto = HTMLMediaElement.prototype;
    var origPlay = mediaProto.play;
    var origLoad = mediaProto.load;
    var origPause = mediaProto.pause;
    function applyPending(el, entry) {
      var u = urlForKey(entry.key);
      if (!u) { return false; }
      pendingMedia.delete(el);
      var desc = Object.getOwnPropertyDescriptor(mediaProto, 'src');
      /* chama o setter nativo por baixo da nossa interceptação:
         blob: não é chave de asset, então passa direto */
      desc.set.call(el, u);
      return true;
    }
    mediaProto.play = function () {
      var entry = pendingMedia.get(this);
      if (!entry) { return origPlay.call(this); }
      entry.cancelled = false;
      var el = this;
      return ensureKey(entry.key).then(function () {
        if (pendingMedia.get(el) !== entry || entry.cancelled) {
          /* a fala foi pulada/trocada enquanto baixava: não toca a antiga
             nem rejeita (rejeitar derrubaria a fala nova no mesmo elemento) */
          return new Promise(function () {});
        }
        if (!applyPending(el, entry)) { throw new Error('asset'); }
        return origPlay.call(el);
      });
    };
    mediaProto.load = function () {
      var entry = pendingMedia.get(this);
      if (!entry) { return origLoad.call(this); }
      var el = this;
      ensureKey(entry.key).then(function () {
        if (pendingMedia.get(el) === entry && applyPending(el, entry)) {
          origLoad.call(el);
        }
      }).catch(function () {});
    };
    mediaProto.pause = function () {
      var entry = pendingMedia.get(this);
      if (entry) { entry.cancelled = true; }
      return origPause.call(this);
    };
  }

  /* ---- XHR (loader do Phaser: imagens blob, som arraybuffer) ---- */
  if (window.XMLHttpRequest) {
    var xhrProto = XMLHttpRequest.prototype;
    var origOpen = xhrProto.open;
    var origSend = xhrProto.send;
    var origAbort = xhrProto.abort;
    var origSetHeader = xhrProto.setRequestHeader;
    var origOverrideMime = xhrProto.overrideMimeType;
    var origGetHeader = xhrProto.getResponseHeader;
    var origGetAllHeaders = xhrProto.getAllResponseHeaders;
    var fakeXhr = new WeakMap(); /* xhr -> {key, aborted} */

    xhrProto.open = function (method, url) {
      var key = keyFor(url);
      if (key) {
        fakeXhr.set(this, { key: key, aborted: false });
        defineXhrProps(this, { readyState: 1, status: 0, statusText: '', responseURL: '' });
        return;
      }
      fakeXhr.delete(this);
      return origOpen.apply(this, arguments);
    };
    xhrProto.setRequestHeader = function () {
      if (fakeXhr.has(this)) { return; }
      return origSetHeader.apply(this, arguments);
    };
    xhrProto.overrideMimeType = function () {
      if (fakeXhr.has(this)) { return; }
      return origOverrideMime.apply(this, arguments);
    };
    xhrProto.abort = function () {
      var fake = fakeXhr.get(this);
      if (fake) {
        fake.aborted = true;
        defineXhrProps(this, { readyState: 4, status: 0, statusText: '' });
        this.dispatchEvent(new Event('abort'));
        this.dispatchEvent(new Event('loadend'));
        return;
      }
      return origAbort.apply(this, arguments);
    };
    xhrProto.getResponseHeader = function (name) {
      var fake = fakeXhr.get(this);
      if (fake) {
        var blob = blobCache[fake.key];
        if (/^content-type$/i.test(name)) { return blob ? blob.type : MIME[extOf(fake.key)] || null; }
        if (/^content-length$/i.test(name)) { return blob ? String(blob.size) : null; }
        return null;
      }
      return origGetHeader.apply(this, arguments);
    };
    xhrProto.getAllResponseHeaders = function () {
      var fake = fakeXhr.get(this);
      if (fake) {
        var blob = blobCache[fake.key];
        return 'content-type: ' + (blob ? blob.type : MIME[extOf(fake.key)] || 'application/octet-stream') +
          '\r\ncontent-length: ' + (blob ? blob.size : 0) + '\r\n';
      }
      return origGetAllHeaders.apply(this, arguments);
    };
    function defineXhrProps(xhr, props) {
      Object.keys(props).forEach(function (name) {
        try {
          Object.defineProperty(xhr, name, {
            configurable: true, enumerable: true, writable: true, value: props[name]
          });
        } catch (e) {}
      });
    }
    xhrProto.send = function () {
      var fake = fakeXhr.get(this);
      if (!fake) { return origSend.apply(this, arguments); }
      var xhr = this;
      ensureKey(fake.key).then(function () {
        if (fake.aborted) { return; }
        var blob = blobFor(fake.key);
        if (!blob) { throw new Error(fake.key); }
        var type = xhr.responseType || '';
        var finish = function (response, responseText) {
          if (fake.aborted) { return; }
          defineXhrProps(xhr, {
            readyState: 4, status: 200, statusText: 'OK',
            responseURL: new URL(fake.key, window.location.href).href,
            response: response, responseText: responseText
          });
          try {
            xhr.dispatchEvent(new ProgressEvent('progress', {
              lengthComputable: true, loaded: blob.size, total: blob.size
            }));
          } catch (e) {}
          xhr.dispatchEvent(new Event('readystatechange'));
          xhr.dispatchEvent(new Event('load'));
          xhr.dispatchEvent(new Event('loadend'));
        };
        if (type === 'blob') { finish(blob, ''); }
        else if (type === 'arraybuffer') {
          blob.arrayBuffer().then(function (buf) { finish(buf, ''); });
        } else if (type === 'json') {
          blob.text().then(function (text) {
            var parsed = null;
            try { parsed = JSON.parse(text); } catch (e) {}
            finish(parsed, text);
          });
        } else {
          blob.text().then(function (text) { finish(text, text); });
        }
      }).catch(function () {
        if (fake.aborted) { return; }
        defineXhrProps(xhr, { readyState: 4, status: 404, statusText: 'Not Found', response: null, responseText: '' });
        xhr.dispatchEvent(new Event('readystatechange'));
        xhr.dispatchEvent(new Event('error'));
        xhr.dispatchEvent(new Event('loadend'));
      });
    };
  }

  /* ---- fetch ---- */
  if (window.fetch) {
    var origFetch = window.fetch;
    window.fetch = function (input, init) {
      var path = typeof input === 'string' ? input : (input && input.url);
      var key = path ? keyFor(path) : null;
      if (!key) { return origFetch.call(this, input, init); }
      return ensureKey(key).then(function () {
        var blob = blobFor(key);
        return new Response(blob, { status: 200, headers: { 'Content-Type': blob.type } });
      });
    };
  }

  /* Depois que as imagens da abertura chegam, baixa as vozes em segundo
     plano (irmãs primeiro) pra nenhuma fala esperar pacote no meio da
     historinha. Sem pressa: um pacote por vez. */
  var voiceChunks = Object.keys(MANIFEST).filter(function (c) {
    return c.indexOf('dados-vozes') === 0;
  }).sort();
  var imageChunks = Object.keys(MANIFEST).filter(function (c) {
    return c.indexOf('dados-imagens') === 0;
  });
  function preloadVoices() {
    var chain = Promise.resolve();
    voiceChunks.forEach(function (chunk) {
      chain = chain.then(function () { return ensureChunk(chunk).catch(function () {}); });
    });
  }
  var waited = 0;
  setTimeout(function waitImages() {
    var pending = imageChunks.some(function (c) { return chunkPromises[c]; }) &&
      !imageChunks.every(function (c) {
        var keys = MANIFEST[c] || [];
        return keys.length && (ASSETS[keys[0]] || blobCache[keys[0]]);
      });
    if (!pending || waited > 30000) { preloadVoices(); return; }
    waited += 1000;
    setTimeout(waitImages, 1000);
  }, 4000);
})();
