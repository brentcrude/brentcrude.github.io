/* Seal and open a small secret (the GitHub token) with the blog password.

   Argon2id (64 MiB, 3 passes) turns the password and a random salt into a
   256-bit key. AES-256-GCM encrypts the token with that key. Only the
   ciphertext goes into the repository. The password never leaves the browser
   and is never stored.

   This protects the token from a reader who does not know the password. It
   does not stop someone who guesses the password offline, but Argon2id makes
   each guess slow and memory-hungry. Use a fine-grained token for this one
   repository, and give it an expiry date. */
(function (global) {
  "use strict";

  var DEFAULTS = { memory: 65536, iterations: 3, parallelism: 1 };
  var SALT_BYTES = 16;
  var IV_BYTES = 12;

  function subtle() {
    if (!global.crypto || !global.crypto.subtle) {
      return Promise.reject(new Error("This browser needs https:// or localhost."));
    }
    return Promise.resolve(global.crypto.subtle);
  }

  function kdf() {
    if (!global.BlogKDF) throw new Error("The Argon2id library did not load. Reload the page.");
    return global.BlogKDF;
  }

  /* password + salt + params -> AES-GCM key */
  function derive(password, salt, params) {
    return kdf()
      .argon2id(password, salt, params)
      .then(function (keyBytes) {
        return subtle().then(function (api) {
          return api.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt", "decrypt"]);
        });
      });
  }

  /* text + password -> a JSON block that is safe to publish. */
  function seal(text, password) {
    var k = kdf();
    var salt = k.randomBytes(SALT_BYTES);
    var iv = k.randomBytes(IV_BYTES);

    return derive(password, salt, DEFAULTS)
      .then(function (key) {
        return subtle().then(function (api) {
          return api.encrypt(
            { name: "AES-GCM", iv: iv },
            key,
            new TextEncoder().encode(text)
          );
        });
      })
      .then(function (buffer) {
        return {
          version: 2,
          kdf: "Argon2id",
          memory: DEFAULTS.memory,
          iterations: DEFAULTS.iterations,
          parallelism: DEFAULTS.parallelism,
          cipher: "AES-256-GCM",
          salt: k.toBase64(salt),
          iv: k.toBase64(iv),
          data: k.toBase64(new Uint8Array(buffer)),
          note: "A GitHub token, sealed with the blog password. It opens only with that password."
        };
      });
  }

  /* A sealed block + password -> the text, or a rejected promise. */
  function open(payload, password) {
    if (!payload || !payload.data || !payload.salt || !payload.iv) {
      return Promise.reject(new Error("No sealed token in the file yet."));
    }
    if (payload.kdf !== "Argon2id") {
      return Promise.reject(new Error("The sealed token uses the old format."));
    }

    var k = kdf();
    var salt = k.fromBase64(payload.salt);
    var iv = k.fromBase64(payload.iv);
    var data = k.fromBase64(payload.data);
    var params = {
      memory: payload.memory || DEFAULTS.memory,
      iterations: payload.iterations || DEFAULTS.iterations,
      parallelism: payload.parallelism || DEFAULTS.parallelism
    };

    return derive(password, salt, params)
      .then(function (key) {
        return subtle().then(function (api) {
          return api.decrypt({ name: "AES-GCM", iv: iv }, key, data);
        });
      })
      .then(function (buffer) {
        return new TextDecoder().decode(buffer);
      })
      .catch(function () {
        throw new Error("The sealed token does not open with this password.");
      });
  }

  global.BlogVault = { seal: seal, open: open };
})(window);
