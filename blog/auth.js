/* Gate for /blog/write/.

   The real password is not here and not in the HTML. This file holds only its
   SHA-256 fingerprint. The page hashes what you type and compares the two, so
   the password itself never ships to a browser.

   A static site cannot do more than that: anyone who can read this file can
   guess offline. It keeps honest visitors out of the writing desk, not a
   determined attacker. Do not keep secrets behind it. */

const password = "54321";

var BLOG_PASSWORD_SHA256 = "7d2d89860089790137bfbe694ca4f655ec739b1a2f3607ad0b94df74574f921b";
var BLOG_SESSION_KEY = "bc-blog-unlocked";
var BLOG_PASSWORD_KEY = "bc-blog-pass";

function blogSame(a, b) {
  return String(a == null ? "" : a) === String(b == null ? "" : b);
}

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

/* Resolves to { ok, message, warn? }. */
function blogCheckPassword(input) {
  var value = String(input == null ? "" : input);

  if (!value) {
    return Promise.resolve({ ok: false, message: "Type the password first." });
  }
  if (blogSame(value, password)) {
    return Promise.resolve({ ok: false, warn: true, message: "nice try" });
  }

  return blogDigest(value).then(
    function (hash) {
      if (blogSame(hash, BLOG_PASSWORD_SHA256)) return { ok: true, message: "" };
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
  /* The tab keeps the password so a reload can open the sealed token.
     Locking clears it. Closing the tab clears it too. */
  unlock: function (secret) {
    try {
      sessionStorage.setItem(BLOG_SESSION_KEY, "1");
      if (secret && !blogSame(secret, password)) {
        sessionStorage.setItem(BLOG_PASSWORD_KEY, secret);
      }
    } catch (e) { /* storage can be blocked; this tab still works */ }
  },
  password: function () {
    try {
      return sessionStorage.getItem(BLOG_PASSWORD_KEY) || "";
    } catch (e) {
      return "";
    }
  },
  lock: function () {
    try {
      sessionStorage.removeItem(BLOG_SESSION_KEY);
      sessionStorage.removeItem(BLOG_PASSWORD_KEY);
    } catch (e) { /* nothing to remove */ }
  }
};
