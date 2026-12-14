/* Seal and open a small secret (the GitHub token) with the blog password.

   The password is stretched with PBKDF2-SHA256, then AES-GCM encrypts the
   token. Only the ciphertext goes into the repository. The password never
   leaves the browser and is never stored.

   This protects the token from a reader who does not know the password. It
   does not protect it from someone who guesses the password offline. Use a
   fine-grained token for this one repository, and give it an expiry date. */
(function (global) {
  "use strict";

  var ITERATIONS = 250000;
  var SALT_BYTES = 16;
  var IV_BYTES = 12;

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

  function subtle() {
    if (!global.crypto || !global.crypto.subtle) {
      return Promise.reject(new Error("This browser needs https:// or localhost."));
    }
    return Promise.resolve(global.crypto.subtle);
  }

  function derive(password, salt, iterations) {
    return subtle().then(function (crypto) {
      return crypto
        .importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"])
        .then(function (base) {
          return crypto.deriveKey(
            { name: "PBKDF2", salt: salt, iterations: iterations, hash: "SHA-256" },
            base,
            { name: "AES-GCM", length: 256 },
            false,
            ["encrypt", "decrypt"]
          );
        });
    });
  }

  /* text + password -> a JSON block that is safe to publish. */
  function seal(text, password) {
    return subtle().then(function (crypto) {
      var salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
      var iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));

      return derive(password, salt, ITERATIONS)
        .then(function (key) {
          return crypto.subtle.encrypt(
            { name: "AES-GCM", iv: iv },
            key,
            new TextEncoder().encode(text)
          );
        })
        .then(function (buffer) {
          return {
            version: 1,
            kdf: "PBKDF2-SHA256",
            iterations: ITERATIONS,
            salt: toBase64(salt),
            iv: toBase64(iv),
            data: toBase64(new Uint8Array(buffer)),
            note: "A GitHub token, sealed with the blog password. It opens only with that password."
          };
        });
    });
  }

  /* A sealed block + password -> the text, or a rejected promise. */
  function open(payload, password) {
    if (!payload || !payload.data || !payload.salt || !payload.iv) {
      return Promise.reject(new Error("No sealed token in the file yet."));
    }

    var salt = fromBase64(payload.salt);
    var iv = fromBase64(payload.iv);
    var data = fromBase64(payload.data);

    return derive(password, salt, payload.iterations || ITERATIONS)
      .then(function (key) {
        return global.crypto.subtle.decrypt({ name: "AES-GCM", iv: iv }, key, data);
      })
      .then(function (buffer) {
        return new TextDecoder().decode(buffer);
      })
      .catch(function () {
        throw new Error("The sealed token does not open with this password.");
      });
  }

  global.BlogVault = { seal: seal, open: open, iterations: ITERATIONS };
})(window);
