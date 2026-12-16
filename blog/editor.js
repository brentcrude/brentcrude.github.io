/* /blog/write/ — the locked editor.
   Unlock with the password, write a post, save it to this browser,
   then download posts.json or publish it to GitHub. */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };

  var gate = $("gate");
  var editor = $("editor");
  var lockForm = $("lockForm");
  var lockInput = $("lockInput");
  var lockMsg = $("lockMsg");
  var lockBtn = $("lockBtn");

  var rows = $("postRows");
  var tally = $("postTally");
  var form = $("postForm");
  var fTitle = $("fTitle");
  var fSlug = $("fSlug");
  var fDate = $("fDate");
  var fTags = $("fTags");
  var fSummary = $("fSummary");
  var fBody = $("fBody");
  var fDraft = $("fDraft");
  var preview = $("preview");
  var msg = $("editorMsg");
  var toolbar = $("toolbar");
  var saveBtn = $("saveBtn");
  var viewBtn = $("viewBtn");
  var deleteBtn = $("deleteBtn");
  var exportBtn = $("exportBtn");
  var resetBtn = $("resetBtn");
  var lockNow = $("lockNow");
  var newBtn = $("newBtn");

  var ghToken = $("ghToken");
  var ghBtn = $("ghBtn");
  var ghSeal = $("ghSeal");
  var ghMsg = $("ghMsg");

  var REPO = "brentcrude/brentcrude.github.io";
  var BRANCH = "main";
  var GH_KEY = "bc-blog-gh-token";

  var posts = [];
  var base = null;        /* the live posts.json this browser last saw */
  var current = null;      /* slug of the post in the form, null for a new one */
  var slugTouched = false;
  var previewOn = true;
  var saveTimer = null;
  var sessionPassword = "";  /* memory only, plus the tab session */
  var sessionToken = "";

  if (!editor) return;

  /* ---------------- small helpers ---------------- */

  function setMsg(target, text, kind) {
    target.textContent = text || "";
    target.className = target.className.replace(/\s*is-(error|ok|mock)/g, "") + (kind ? " " + kind : "");
  }

  function splitTags(value) {
    return String(value || "")
      .split(",")
      .map(function (tag) { return tag.trim(); })
      .filter(Boolean);
  }

  /* ---------------- gate ---------------- */

  function showGate() {
    gate.hidden = false;
    editor.hidden = true;
    lockInput.value = "";
    setTimeout(function () { lockInput.focus(); }, 30);
  }

  function showEditor() {
    gate.hidden = true;
    editor.hidden = false;
    load();
    loadVault();
  }

  lockForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var value = lockInput.value;
    if (!value) {
      setMsg(lockMsg, "Type the password first.", "is-error");
      lockInput.focus();
      return;
    }

    lockBtn.disabled = true;
    setMsg(lockMsg, "Checking…");

    window.BlogAuth.check(value).then(function (result) {
      lockBtn.disabled = false;
      if (result.ok) {
        sessionPassword = value;
        window.BlogAuth.unlock(value);
        setMsg(lockMsg, "");
        lockInput.value = "";
        showEditor();
        return;
      }
      setMsg(lockMsg, result.message, result.warn ? "is-warn" : "is-error");
      lockInput.value = "";
      lockInput.focus();
    });
  });

  lockNow.addEventListener("click", function () {
    window.BlogAuth.lock();
    sessionPassword = "";
    sessionToken = "";
    current = null;
    posts = [];
    form.reset();
    rows.textContent = "";
    showGate();
  });

  /* ---------------- loading ---------------- */

  function load() {
    window.BlogStore.remote()
      .then(function (remoteList) {
        var saved = window.BlogStore.readLocalRecord();
        if (saved) {
          var result = window.BlogStore.merge(saved.base || remoteList, saved.posts, remoteList);
          posts = result.posts;
          base = remoteList.slice();
          window.BlogStore.save(posts, base);
          renderRows();
          if (posts.length) selectPost(posts[0].slug);
          else newPost();
          if (result.pulled) {
            setMsg(msg, "Pulled " + result.pulled + " newer post(s) from the live file.", "is-ok");
          }
          return;
        }
        base = remoteList.slice();
        posts = remoteList.slice();
        renderRows();
        if (posts.length) selectPost(posts[0].slug);
        else newPost();
      })
      .catch(function () {
        var saved = window.BlogStore.readLocalRecord();
        base = saved ? saved.base : null;
        posts = saved ? saved.posts : [];
        renderRows();
        if (posts.length) selectPost(posts[0].slug);
        else newPost();
        setMsg(msg, "Could not read the live posts.json. Publishing will wait until it can.", "is-error");
      });
  }

  function renderRows() {
    rows.textContent = "";
    tally.textContent = String(posts.length);

    if (!posts.length) {
      var none = document.createElement("li");
      none.className = "post-pick";
      none.textContent = "No posts yet.";
      rows.appendChild(none);
      return;
    }

    posts.forEach(function (post) {
      var li = document.createElement("li");
      var button = document.createElement("button");
      button.type = "button";
      button.className = "post-pick";
      button.setAttribute("aria-current", post.slug === current ? "true" : "false");
      button.textContent = post.title || "Untitled";

      var meta = document.createElement("small");
      meta.textContent = window.BlogUtil.prettyDate(post.date) + (post.draft ? " · draft" : "");
      button.appendChild(meta);

      button.addEventListener("click", function () { selectPost(post.slug); });
      li.appendChild(button);
      rows.appendChild(li);
    });
  }

  function selectPost(slug) {
    var post = null;
    posts.forEach(function (item) {
      if (item.slug === slug) post = item;
    });
    if (!post) return;

    current = post.slug;
    slugTouched = true;

    fTitle.value = post.title;
    fSlug.value = post.slug;
    fDate.value = post.date;
    fTags.value = post.tags.join(", ");
    fSummary.value = post.summary || "";
    fBody.value = post.body || "";
    fDraft.checked = post.draft === true;

    viewBtn.disabled = false;
    deleteBtn.disabled = false;
    setMsg(msg, "");
    renderPreview();
    renderRows();
  }

  function newPost() {
    current = null;
    slugTouched = false;
    form.reset();
    fDate.value = window.BlogUtil.today();
    fDraft.checked = false;
    viewBtn.disabled = true;
    deleteBtn.disabled = true;
    setMsg(msg, "New post. Nothing is saved until you press Save.");
    renderPreview();
    renderRows();
    fTitle.focus();
  }

  /* ---------------- form ---------------- */

  fTitle.addEventListener("input", function () {
    if (!slugTouched) fSlug.value = window.BlogUtil.slugify(fTitle.value);
  });

  fSlug.addEventListener("input", function () {
    slugTouched = true;
  });

  fBody.addEventListener("input", function () {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(renderPreview, 140);
  });

  function renderPreview() {
    if (!previewOn) return;
    var body = fBody.value.trim();
    if (!body) {
      preview.innerHTML = '<p class="preview-empty">Preview appears here.</p>';
      return;
    }
    preview.innerHTML = window.BlogMD.render(fBody.value);
  }

  newBtn.addEventListener("click", newPost);

  form.addEventListener("submit", saveCurrent);

  function saveCurrent(event) {
    if (event) event.preventDefault();

    var title = fTitle.value.trim();
    if (!title) {
      setMsg(msg, "A post needs a title.", "is-error");
      fTitle.focus();
      return;
    }

    var slug = window.BlogUtil.slugify(fSlug.value || title);
    if (!slug) {
      setMsg(msg, "The slug needs at least one letter or number.", "is-error");
      fSlug.focus();
      return;
    }

    var clash = posts.some(function (post) {
      return post.slug === slug && post.slug !== current;
    });
    if (clash) slug = slug + "-2";

    var post = {
      slug: slug,
      title: title,
      date: fDate.value || window.BlogUtil.today(),
      tags: splitTags(fTags.value),
      summary: fSummary.value.trim(),
      body: fBody.value,
      draft: fDraft.checked
    };

    var index = -1;
    posts.forEach(function (item, i) {
      if (item.slug === current) index = i;
    });
    if (index >= 0) posts[index] = post;
    else posts.push(post);

    current = slug;
    slugTouched = true;
    fSlug.value = slug;

    if (!window.BlogStore.save(posts, base)) {
      setMsg(msg, "This browser refused to store the post. Download the file instead.", "is-error");
      return;
    }

    posts = window.BlogStore.sortPosts(posts);
    renderRows();
    renderPreview();
    viewBtn.disabled = false;
    deleteBtn.disabled = false;
    setMsg(msg, "Saved in this browser. Download posts.json, or publish, to go live.", "is-ok");
  }

  deleteBtn.addEventListener("click", function () {
    if (!current) return;
    if (!window.confirm("Delete \"" + fTitle.value.trim() + "\" from the working copy?")) return;

    posts = posts.filter(function (post) { return post.slug !== current; });
    window.BlogStore.save(posts, base);
    renderRows();

    if (posts.length) {
      selectPost(posts[0].slug);
      setMsg(msg, "Post deleted from this browser.", "is-ok");
    } else {
      newPost();
      setMsg(msg, "Post deleted. The working copy is empty.", "is-ok");
    }
  });

  viewBtn.addEventListener("click", function () {
    if (!current) return;
    window.open("/blog/#/" + encodeURIComponent(current), "_blank", "noopener");
  });

  exportBtn.addEventListener("click", function () {
    window.BlogStore.download(posts);
    setMsg(msg, "posts.json downloaded. Commit it to /blog/ to publish.", "is-ok");
  });

  resetBtn.addEventListener("click", function () {
    if (!window.confirm("Drop the copy in this browser and reload the published posts.json?")) return;
    window.BlogStore.clearLocal();
    window.BlogStore.remote()
      .then(function (remoteList) {
        base = remoteList.slice();
        posts = remoteList.slice();
        current = null;
        renderRows();
        if (posts.length) selectPost(posts[0].slug);
        else newPost();
        setMsg(msg, "Reloaded the published file.", "is-ok");
      })
      .catch(function () {
        setMsg(msg, "Could not read the live posts.json.", "is-error");
      });
  });

  /* ---------------- toolbar ---------------- */

  function replaceSelection(before, after, placeholder) {
    var start = fBody.selectionStart;
    var end = fBody.selectionEnd;
    var value = fBody.value;
    var chosen = value.slice(start, end) || placeholder || "";

    fBody.value = value.slice(0, start) + before + chosen + after + value.slice(end);
    fBody.focus();
    fBody.selectionStart = start + before.length;
    fBody.selectionEnd = start + before.length + chosen.length;
    renderPreview();
  }

  function toggleLineStart(marker) {
    var value = fBody.value;
    var start = fBody.selectionStart;
    var end = fBody.selectionEnd;
    var lineStart = value.lastIndexOf("\n", start - 1) + 1;
    var lineEnd = value.indexOf("\n", end);
    if (lineEnd === -1) lineEnd = value.length;

    var block = value.slice(lineStart, lineEnd) || "";
    var lines = block.split("\n");
    var allMarked = lines.every(function (line) { return line.indexOf(marker) === 0; });

    var updated = lines
      .map(function (line) {
        if (allMarked) return line.slice(marker.length);
        return marker + line;
      })
      .join("\n");

    fBody.value = value.slice(0, lineStart) + updated + value.slice(lineEnd);
    fBody.focus();
    fBody.selectionStart = lineStart;
    fBody.selectionEnd = lineStart + updated.length;
    renderPreview();
  }

  toolbar.addEventListener("click", function (event) {
    var button = event.target.closest("[data-tool]");
    if (!button) return;

    var tool = button.getAttribute("data-tool");
    if (tool === "heading") toggleLineStart("## ");
    else if (tool === "list") toggleLineStart("- ");
    else if (tool === "quote") toggleLineStart("> ");
    else if (tool === "bold") replaceSelection("**", "**", "bold text");
    else if (tool === "italic") replaceSelection("*", "*", "italic text");
    else if (tool === "code") replaceSelection("`", "`", "code");
    else if (tool === "link") replaceSelection("[", "](https://)", "link text");
    else if (tool === "preview") {
      previewOn = !previewOn;
      preview.hidden = !previewOn;
      button.classList.toggle("is-on", previewOn);
      if (previewOn) renderPreview();
    }
  });

  /* Ctrl/Cmd + S saves the post. */
  document.addEventListener("keydown", function (event) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      saveCurrent();
    }
  });

  /* ---------------- GitHub publish ---------------- */

  function base64(text) {
    var bytes = new TextEncoder().encode(text);
    var binary = "";
    for (var i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function contentsUrl(path) {
    return "https://api.github.com/repos/" + REPO + "/contents/" + path;
  }

  /* Create or replace one file on the branch. */
  function putFile(path, text, message, token) {
    var headers = {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json"
    };

    return fetch(contentsUrl(path), { headers: headers, cache: "no-store" })
      .then(function (response) {
        if (response.status === 404) return null;
        if (!response.ok) throw new Error("GitHub said " + response.status);
        return response.json();
      })
      .then(function (info) {
        return fetch(contentsUrl(path), {
          method: "PUT",
          headers: headers,
          body: JSON.stringify({
            message: message,
            content: base64(text),
            branch: BRANCH,
            sha: info && info.sha ? info.sha : undefined
          })
        });
      })
      .then(function (response) {
        if (!response.ok) {
          var hint = "";
          if (response.status === 401) {
            hint = " The token is expired or wrong. Make a new one.";
          } else if (response.status === 403) {
            hint = " The token needs Contents: Read and write on " + REPO + ", with this repository selected.";
          }
          return response.text().then(function (body) {
            var error = new Error("Commit failed (" + response.status + ")." + hint + " " + body.slice(0, 120));
            error.status = response.status;
            throw error;
          });
        }
        return response.json();
      });
  }

  function currentToken() {
    return ghToken.value.trim() || sessionToken;
  }

  function publish() {
    var token = currentToken();
    if (!token) {
      setMsg(ghMsg, "No token yet. Paste one and press Seal token, once.", "is-error");
      ghToken.focus();
      return;
    }

    ghBtn.disabled = true;
    setMsg(ghMsg, "Checking the live file…");

    var tries = 0;

    function attempt() {
      tries++;
      return window.BlogStore.remote().then(function (remoteList) {
        var merged = window.BlogStore.merge(base, posts, remoteList);

        return putFile("blog/posts.json", window.BlogStore.asFile(merged.posts), "blog: publish posts", token)
          .then(
            function () {
              posts = merged.posts.slice();
              base = merged.posts.slice();
              window.BlogStore.save(posts, base);
              renderRows();
              try { localStorage.setItem(GH_KEY, token); } catch (e) { /* not fatal */ }

              var text = "Published. GitHub Pages takes about a minute to serve it.";
              if (merged.pulled) text += " Kept " + merged.pulled + " post(s) from the live file.";
              if (merged.replaced) text += " Your copy replaced " + merged.replaced + " newer edit(s) made elsewhere.";
              setMsg(ghMsg, text, "is-ok");
            },
            function (error) {
              if (error && error.status === 409 && tries < 3) return attempt();
              throw error;
            }
          );
      });
    }

    attempt()
      .catch(function (error) {
        setMsg(ghMsg, error.message || "Could not publish. Nothing was changed.", "is-error");
      })
      .then(function () {
        ghBtn.disabled = false;
      });
  }

  /* Encrypt the token with the password and put the ciphertext in the repo. */
  function sealToken() {
    var token = currentToken();
    var secret = sessionPassword || window.BlogAuth.password();

    if (!token) {
      setMsg(ghMsg, "Paste the GitHub token once, then press Seal token.", "is-error");
      ghToken.focus();
      return;
    }
    if (!secret) {
      setMsg(ghMsg, "Unlock with the password to seal the token.", "is-error");
      return;
    }

    ghBtn.disabled = true;
    ghSeal.disabled = true;
    setMsg(ghMsg, "Sealing…");

    window.BlogVault.seal(token, secret)
      .then(function (payload) {
        return putFile(
          "blog/secret.json",
          JSON.stringify(payload, null, 2) + "\n",
          "blog: seal the publishing token",
          token
        );
      })
      .then(function () {
        sessionToken = token;
        try { localStorage.setItem(GH_KEY, token); } catch (e) { /* not fatal */ }
        setMsg(ghMsg, "Sealed into blog/secret.json. Unlocking the desk now opens the token.", "is-ok");
      })
      .catch(function (error) {
        setMsg(ghMsg, error.message, "is-error");
      })
      .then(function () {
        ghBtn.disabled = false;
        ghSeal.disabled = false;
      });
  }

  /* Open the sealed token with the password of this session. */
  function loadVault() {
    var secret = sessionPassword || window.BlogAuth.password();
    if (secret) sessionPassword = secret;

    fetch("/blog/secret.json", { cache: "no-store" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .catch(function () { return null; })
      .then(function (payload) {
        if (!payload || !payload.data) return; /* nothing sealed yet */

        if (!secret) {
          setMsg(ghMsg, "A token is sealed in this repo. Unlock again to open it.", "is-error");
          return;
        }

        return window.BlogVault.open(payload, secret)
          .then(function (text) {
            sessionToken = text.trim();
            if (!ghToken.value) ghToken.value = sessionToken;
            setMsg(ghMsg, "Token opened from blog/secret.json. Publishing needs one click.", "is-ok");
          })
          .catch(function (error) {
            setMsg(ghMsg, error.message + " Seal the token again with the current password.", "is-error");
          });
      });
  }

  var ghForm = $("ghForm");
  ghForm.addEventListener("submit", function (event) {
    event.preventDefault();
    publish();
  });

  ghSeal.addEventListener("click", sealToken);

  try {
    var savedToken = localStorage.getItem(GH_KEY);
    if (savedToken) {
      ghToken.value = savedToken;
      sessionToken = savedToken;
    }
  } catch (e) { /* storage blocked; the field stays empty */ }

  /* ---------------- start ---------------- */

  if (window.BlogAuth.isUnlocked()) showEditor();
  else showGate();
})();
