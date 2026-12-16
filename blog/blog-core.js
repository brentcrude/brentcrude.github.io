/* Shared pieces for /blog/: where posts live, a small Markdown renderer and
   a few helpers. No dependencies, no build step. */
(function (global) {
  "use strict";

  var FILE = "/blog/posts.json";
  var KEY = "bc-blog-posts";
  var publishedPromise = null;

  /* ---------- helpers ---------- */

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function slugify(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70);
  }

  function today() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function prettyDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return String(iso || "");
    var parts = iso.split("-").map(Number);
    var d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    if (isNaN(d.getTime())) return iso;
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return d.getUTCDate() + " " + months[d.getUTCMonth()] + " " + d.getUTCFullYear();
  }

  /* ---------- posts ---------- */

  function normalise(raw) {
    var post = raw && typeof raw === "object" ? raw : {};
    var title = String(post.title || "Untitled").trim();
    return {
      slug: slugify(post.slug || title) || "post",
      title: title,
      date: /^\d{4}-\d{2}-\d{2}$/.test(post.date) ? post.date : today(),
      tags: Array.isArray(post.tags)
        ? post.tags.map(function (t) { return String(t).trim(); }).filter(Boolean)
        : String(post.tags || "").split(",").map(function (t) { return t.trim(); }).filter(Boolean),
      summary: String(post.summary || "").trim(),
      body: typeof post.body === "string" ? post.body : "",
      draft: post.draft === true
    };
  }

  function sortPosts(list) {
    return list.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return a.title.localeCompare(b.title);
    });
  }

  /* The browser copy: the posts the writer has, plus the live file they last
     saw (the base for a three-way merge before publishing). */
  function readLocalRecord() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      var list = Array.isArray(data) ? data : data && Array.isArray(data.posts) ? data.posts : null;
      if (!list) return null;
      var base = data && Array.isArray(data.base) ? data.base.map(normalise) : null;
      return { posts: list.map(normalise), base: base };
    } catch (e) {
      return null;
    }
  }

  function readLocal() {
    var record = readLocalRecord();
    return record ? record.posts : null;
  }

  function writeLocal(list, baseList) {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        posts: list,
        base: Array.isArray(baseList) ? baseList : []
      }));
      return true;
    } catch (e) {
      return false;
    }
  }

  function fetchPublished() {
    if (publishedPromise) return publishedPromise;
    publishedPromise = fetch(FILE, { cache: "no-cache" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        var list = Array.isArray(data) ? data : data && Array.isArray(data.posts) ? data.posts : [];
        return list.map(normalise);
      })
      .catch(function () {
        return [];
      });
    return publishedPromise;
  }

  function merge(published, local) {
    var bySlug = {};
    var order = [];
    published.concat(local || []).forEach(function (post) {
      if (!bySlug[post.slug]) order.push(post.slug);
      bySlug[post.slug] = post; /* a local copy wins over the published one */
    });
    return sortPosts(order.map(function (slug) { return bySlug[slug]; }));
  }

  /* A fresh read of the live file. The editor merges against this before it
     publishes, so a stale copy in one browser cannot wipe newer posts. */
  function fetchRemote() {
    return fetch(FILE + "?t=" + Date.now(), { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("Could not read the live posts.json (HTTP " + res.status + "). Nothing was changed.");
        return res.json();
      })
      .then(function (data) {
        var list = Array.isArray(data) ? data : data && Array.isArray(data.posts) ? data.posts : [];
        return list.map(normalise);
      })
      .catch(function (error) {
        if (error && /^Could not read/.test(error.message)) throw error;
        throw new Error("Could not read the live posts.json. Nothing was changed.");
      });
  }

  function postSig(post) {
    if (!post) return "";
    return JSON.stringify([post.title, post.date, post.tags, post.summary, post.body, post.draft]);
  }

  function toMap(list) {
    var map = {};
    (list || []).forEach(function (post) { map[post.slug] = post; });
    return map;
  }

  /* Three-way merge: base (live file last seen), local (this browser) and
     remote (live file now). Local additions and edits win. Local deletions
     apply only if the live post is unchanged since base; a newer live edit is
     kept. Posts added or edited on the live side are pulled in. */
  function merge(baseList, localList, remoteList) {
    var b = toMap(baseList), l = toMap(localList), r = toMap(remoteList);
    var slugs = {};
    [b, l, r].forEach(function (map) {
      Object.keys(map).forEach(function (slug) { slugs[slug] = true; });
    });

    var out = [];
    var pulled = 0;      /* live posts or edits this browser did not have */
    var replaced = 0;    /* live edits this browser's copy overwrote */

    Object.keys(slugs).forEach(function (slug) {
      var bp = b[slug], lp = l[slug], rp = r[slug];

      if (lp) {
        if (bp && postSig(bp) === postSig(lp)) {
          if (!rp) return; /* local copy untouched, deleted live */
          if (postSig(rp) !== postSig(bp)) pulled++;
          out.push(rp);
          return;
        }
        out.push(lp); /* local add or edit */
        if (bp && rp && postSig(rp) !== postSig(bp) && postSig(rp) !== postSig(lp)) replaced++;
        return;
      }

      if (bp) {
        /* Deleted in this browser. */
        if (!rp) return; /* already gone live */
        if (postSig(rp) === postSig(bp)) return; /* live copy untouched: keep the delete */
        pulled++;
        out.push(rp); /* edited live after the delete: keep the edit */
        return;
      }

      if (rp) { out.push(rp); pulled++; } /* new on the live side */
    });

    return { posts: sortPosts(out), pulled: pulled, replaced: replaced };
  }

  /* Everything the reader can see, plus the writer's local copy. */
  function all() {
    return fetchPublished().then(function (published) {
      return merge(published, readLocal() || []);
    });
  }

  /* The list the editor edits: the local working copy if there is one,
     otherwise a copy of the published file. */
  function working() {
    var local = readLocal();
    if (local) return Promise.resolve(sortPosts(local));
    return fetchPublished().then(sortPosts);
  }

  function save(list, baseList) {
    return writeLocal(
      sortPosts(list.map(normalise)),
      baseList ? sortPosts(baseList.map(normalise)) : []
    );
  }

  function clearLocal() {
    try {
      localStorage.removeItem(KEY);
    } catch (e) { /* storage can be blocked; nothing to clear */ }
  }

  function asFile(list) {
    return JSON.stringify({ posts: sortPosts(list.map(normalise)) }, null, 2) + "\n";
  }

  function download(list) {
    var blob = new Blob([asFile(list)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "posts.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ---------- Markdown ---------- */

  function inline(text) {
    var out = escapeHtml(text);
    out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/(^|[\s(])\*([^*\n]+)\*(?![\w*])/g, "$1<em>$2</em>");
    out = out.replace(/(^|[\s(])_([^_\n]+)_(?![\w_])/g, "$1<em>$2</em>");
    out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (match, label, url) {
      if (!/^(https?:\/\/|\/|#|mailto:)/i.test(url)) return match;
      var external = /^https?:/i.test(url);
      return (
        '<a href="' + url + '"' +
        (external ? ' rel="noopener" target="_blank"' : "") +
        ">" + label + "</a>"
      );
    });
    return out;
  }

  function renderMarkdown(source) {
    var lines = String(source || "").replace(/\r\n?/g, "\n").split("\n");
    var html = [];
    var listType = null;
    var paragraph = [];

    function flushParagraph() {
      if (!paragraph.length) return;
      html.push("<p>" + paragraph.map(inline).join("<br>") + "</p>");
      paragraph = [];
    }

    function closeList() {
      if (!listType) return;
      html.push("</" + listType + ">");
      listType = null;
    }

    function openList(type) {
      if (listType === type) return;
      closeList();
      html.push("<" + type + ">");
      listType = type;
    }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];

      if (/^```/.test(line)) {
        flushParagraph();
        closeList();
        var code = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i])) {
          code.push(lines[i]);
          i++;
        }
        html.push("<pre><code>" + escapeHtml(code.join("\n")) + "</code></pre>");
        continue;
      }

      if (!line.trim()) {
        flushParagraph();
        closeList();
        continue;
      }

      var heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (heading) {
        flushParagraph();
        closeList();
        var level = Math.min(heading[1].length + 1, 4); /* # -> h2, ## -> h3 */
        html.push("<h" + level + ">" + inline(heading[2]) + "</h" + level + ">");
        continue;
      }

      if (/^\s*(---|\*\*\*|___)\s*$/.test(line)) {
        flushParagraph();
        closeList();
        html.push("<hr>");
        continue;
      }

      if (/^>\s?/.test(line)) {
        flushParagraph();
        closeList();
        var quote = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          quote.push(lines[i].replace(/^>\s?/, ""));
          i++;
        }
        i--;
        html.push("<blockquote><p>" + quote.map(inline).join("<br>") + "</p></blockquote>");
        continue;
      }

      if (/^\s*[-*+]\s+/.test(line)) {
        flushParagraph();
        openList("ul");
        html.push("<li>" + inline(line.replace(/^\s*[-*+]\s+/, "")) + "</li>");
        continue;
      }

      if (/^\s*\d+[.)]\s+/.test(line)) {
        flushParagraph();
        openList("ol");
        html.push("<li>" + inline(line.replace(/^\s*\d+[.)]\s+/, "")) + "</li>");
        continue;
      }

      closeList();
      paragraph.push(line.trim());
    }

    flushParagraph();
    closeList();
    return html.join("\n");
  }

  function plainText(source, max) {
    var text = String(source || "")
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/[#>*_`\[\]]/g, "")
      .replace(/\(([^)]*)\)/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (max && text.length > max) text = text.slice(0, max - 1).trimEnd() + "…";
    return text;
  }

  global.BlogStore = {
    all: all,
    working: working,
    remote: fetchRemote,
    merge: merge,
    readLocalRecord: readLocalRecord,
    save: save,
    clearLocal: clearLocal,
    asFile: asFile,
    download: download,
    normalise: normalise,
    sortPosts: sortPosts,
    hasLocal: function () { return readLocal() !== null; }
  };

  global.BlogMD = {
    render: renderMarkdown,
    plain: plainText,
    escape: escapeHtml
  };

  global.BlogUtil = {
    slugify: slugify,
    today: today,
    prettyDate: prettyDate
  };
})(window);
