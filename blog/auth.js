/* Gate for /blog/write/.

   The real password is not here and not in the HTML. This file holds only an
   Argon2id hash of it, with its salt and cost parameters. The page runs
   Argon2id on what you type and compares the two, so the password itself never
   ships to a browser.

   A static site cannot do more than that: anyone who can read this file can
   guess offline. Argon2id makes each guess slow and memory-hungry, but a weak
   password still falls. It keeps honest visitors out of the writing desk, not
   a determined attacker. Do not keep secrets behind it. */

const password = "54321";

var BLOG_PASSWORD_SALT = "4+u+aNFGhroVolAUJ9Bi0A==";
var BLOG_PASSWORD_ARGON2 = "560a79be46a0dc692f4110a66f3c1a6ab285f2c61c33988ea041e5eb05e62646";
var BLOG_PASSWORD_KDF = { memory: 65536, iterations: 3, parallelism: 1 };
var BLOG_SESSION_KEY = "bc-blog-unlocked";
var BLOG_PASSWORD_KEY = "bc-blog-pass";

function blogSame(a, b) {
  return String(a == null ? "" : a) === String(b == null ? "" : b);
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

  var kdf = window.BlogKDF;
  if (!kdf) {
    return Promise.resolve({ ok: false, message: "The Argon2id library did not load. Reload the page." });
  }

  return kdf
    .argon2id(value, kdf.fromBase64(BLOG_PASSWORD_SALT), BLOG_PASSWORD_KDF)
    .then(
      function (bytes) {
        if (blogSame(kdf.toHex(bytes), BLOG_PASSWORD_ARGON2)) return { ok: true, message: "" };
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
