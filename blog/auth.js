/* Gate for /blog/write/.

   The real password is not here and not in the HTML. This file holds only its
   SHA-256 fingerprint. The page hashes what you type and compares the two, so
   the password itself never ships to a browser.

   A static site cannot do more than that: anyone who can read this file can
   guess offline. It keeps honest visitors out of the writing desk, not a
   determined attacker. Do not keep secrets behind it. */

/* The dud. This is NOT the blog password. Typing it answers "nice try". */
const password = "tralalero";

var BLOG_PASSWORD_SHA256 = "8a0e928e1d18a0ee1f90964b59fc5a3afbea2ab8f194bc9e4511e16ba342e5c2";
var BLOG_SESSION_KEY = "bc-blog-unlocked";

function blogDigest(text) {
  if (!window.crypto || !window.crypto.subtle) {
    return Promise.reject(new Error("This browser needs https:// or localhost to unlock."));
  }
  var bytes = new TextEncoder().encode(text);
  return window.crypto.subtle.digest("SHA-256", bytes).then(function (buffer) {
    return Array.prototype.map
      .call(new Uint8Array(buffer), function (byte) {
        return byte.toString(16).padStart(2, "0");
      })
      .join("");
  });
}

/* Resolves to { ok, message, mock? }. */
function blogCheckPassword(input) {
  var value = String(input == null ? "" : input);

  if (value === password) {
    return Promise.resolve({ ok: false, mock: true, message: "nice try" });
  }
  if (!value) {
    return Promise.resolve({ ok: false, message: "Type the password first." });
  }

  return blogDigest(value).then(
    function (hash) {
      if (hash === BLOG_PASSWORD_SHA256) return { ok: true, message: "" };
      return { ok: false, message: "Wrong password." };
    },
    function (error) {
      return { ok: false, message: error.message };
    }
  );
}

window.BlogAuth = {
  check: blogCheckPassword,
  isUnlocked: function () {
    try {
      return sessionStorage.getItem(BLOG_SESSION_KEY) === "1";
    } catch (e) {
      return false;
    }
  },
  unlock: function () {
    try {
      sessionStorage.setItem(BLOG_SESSION_KEY, "1");
    } catch (e) { /* storage can be blocked; this tab still works */ }
  },
  lock: function () {
    try {
      sessionStorage.removeItem(BLOG_SESSION_KEY);
    } catch (e) { /* nothing to remove */ }
  }
};
