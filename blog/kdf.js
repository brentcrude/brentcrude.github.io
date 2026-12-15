/* Argon2id key derivation for /blog/.

   hash-wasm (blog/vendor/argon2.umd.min.js, MIT) does the work in WebAssembly.
   The same password, salt and parameters always give the same 32 bytes. */
(function (global) {
  "use strict";

  function toBase64(bytes) {
    var binary = "";
    for (var i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function fromBase64(text) {
    var binary = atob(text || "");
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function toHex(bytes) {
    return Array.prototype.map
      .call(bytes, function (byte) {
        return byte.toString(16).padStart(2, "0");
      })
      .join("");
  }

  function randomBytes(length) {
    var bytes = new Uint8Array(length);
    global.crypto.getRandomValues(bytes);
    return bytes;
  }

  /* password + salt + params -> Promise<Uint8Array> */
  function argon2id(password, salt, params) {
    if (!global.hashwasm || typeof global.hashwasm.argon2id !== "function") {
      return Promise.reject(new Error("The Argon2id library did not load. Reload the page."));
    }
    var p = params || {};
    return global.hashwasm
      .argon2id({
        password: String(password == null ? "" : password),
        salt: salt,
        parallelism: p.parallelism || 1,
        iterations: p.iterations || 3,
        memorySize: p.memory || 65536,
        hashLength: 32,
        outputType: "binary"
      })
      .then(function (hash) {
        return new Uint8Array(hash);
      });
  }

  global.BlogKDF = {
    argon2id: argon2id,
    randomBytes: randomBytes,
    toBase64: toBase64,
    fromBase64: fromBase64,
    toHex: toHex
  };
})(window);
