/* Public side of /blog/: build the list, then show one post for #/slug. */
(function () {
  "use strict";

  var list = document.getElementById("postList");
  var empty = document.getElementById("postEmpty");
  var count = document.getElementById("postCount");
  var word = document.getElementById("postWord");
  var listSection = document.getElementById("posts");
  var reader = document.getElementById("reader");
  var hero = document.getElementById("blogHero");
  var titleEl = document.getElementById("postTitle");
  var dateEl = document.getElementById("postDate");
  var tagsEl = document.getElementById("postTags");
  var bodyEl = document.getElementById("postBody");

  if (!list) return;

  var posts = [];
  var esc = window.BlogMD.escape;
  var pretty = window.BlogUtil.prettyDate;

  function summaryOf(post) {
    if (post.summary) return post.summary;
    return window.BlogMD.plain(post.body, 170);
  }

  function renderList() {
    var published = posts.filter(function (p) { return !p.draft; });

    list.textContent = "";
    count.textContent = String(published.length);
    if (word) word.textContent = published.length === 1 ? "post" : "posts";
    empty.hidden = published.length > 0;

    published.forEach(function (post) {
      var li = document.createElement("li");
      li.className = "post-row";

      var a = document.createElement("a");
      a.className = "post-link";
      a.href = "#/" + encodeURIComponent(post.slug);

      var date = document.createElement("span");
      date.className = "post-date";
      date.textContent = pretty(post.date);

      var main = document.createElement("span");
      var name = document.createElement("span");
      name.className = "post-name";
      name.textContent = post.title;
      var desc = document.createElement("span");
      desc.className = "post-desc";
      desc.textContent = summaryOf(post);
      main.appendChild(name);
      main.appendChild(desc);

      var tags = document.createElement("span");
      tags.className = "post-tags";
      post.tags.slice(0, 3).forEach(function (tag) {
        var pill = document.createElement("span");
        pill.textContent = tag;
        tags.appendChild(pill);
      });

      a.appendChild(date);
      a.appendChild(main);
      a.appendChild(tags);
      li.appendChild(a);
      list.appendChild(li);
    });
  }

  function showPost(slug) {
    var post = null;
    posts.forEach(function (p) {
      if (p.slug === slug) post = p;
    });

    if (!post) {
      listSection.hidden = false;
      reader.hidden = true;
      if (hero) hero.hidden = false;
      return;
    }

    titleEl.textContent = post.title;
    dateEl.textContent = pretty(post.date);
    tagsEl.textContent = "";
    post.tags.forEach(function (tag) {
      var pill = document.createElement("span");
      pill.textContent = tag;
      tagsEl.appendChild(pill);
    });
    bodyEl.innerHTML = window.BlogMD.render(post.body);
    document.title = post.title + " — brentcrude";

    listSection.hidden = true;
    reader.hidden = false;
    if (hero) hero.hidden = true;
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function route() {
    var hash = window.location.hash || "";
    var match = hash.match(/^#\/(.+)$/);
    if (match) {
      showPost(decodeURIComponent(match[1]));
    } else {
      reader.hidden = true;
      listSection.hidden = false;
      if (hero) hero.hidden = false;
      document.title = "Blog — brentcrude";
    }
  }

  window.BlogStore.all().then(function (result) {
    posts = result;
    renderList();
    route();
  });

  window.addEventListener("hashchange", route);
})();
