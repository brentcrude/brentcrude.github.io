/* The hero terminal, made real: a prompt you can type into.
   It reads the showcase from the page itself, so `ls`, `cat` and `cd` can never
   drift away from the cards below. No dependencies, no build step. */
(function () {
  "use strict";

  var term = document.querySelector("[data-term]");
  if (!term) return;
  var form = term.querySelector("[data-term-form]");
  var input = term.querySelector("[data-term-input]");
  var log = term.querySelector("[data-term-log]");
  if (!form || !input || !log) return;

  /* Reveal the prompt only once it can actually do something; without JS the
     static "$" line above it stays and the page reads exactly as before. */
  document.documentElement.classList.add("has-term-input");

  var categories = [];
  var projects = [];
  var commands = {};
  var past = [];
  var at = 0;
  var draft = "";

  function text(el) {
    return el ? (el.textContent || "").replace(/\s+/g, " ").trim() : "";
  }

  function slug(value) {
    return String(value == null ? "" : value)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  /* ---------- catalogue, read from the showcase ---------- */
  Array.prototype.forEach.call(document.querySelectorAll(".cat"), function (section) {
    var category = (section.id || "").replace(/^cat-/, "");
    if (!category) return;
    categories.push(category);
    Array.prototype.forEach.call(section.querySelectorAll(".proj"), function (card) {
      var link = card.tagName === "A" ? card : null;
      projects.push({
        name: text(card.querySelector(".proj-name")),
        path: text(card.querySelector(".proj-path")),
        desc: text(card.querySelector(".proj-desc")),
        tags: Array.prototype.map.call(card.querySelectorAll(".proj-tags > span"), text).join(", "),
        status: text(card.querySelector(".status")),
        category: category,
        href: link ? link.getAttribute("href") : null,
        card: card
      });
    });
  });

  /* "~/projects/tools", "projects/games", "tools/" and "tools" all mean tools */
  function tidy(arg) {
    return String(arg || "")
      .replace(/^~?\/*(projects\/?)?/i, "")
      .trim();
  }

  function findProject(arg) {
    var want = slug(tidy(arg));
    if (!want) return null;
    var exact = null;
    var start = null;
    var loose = null;
    projects.forEach(function (project) {
      var name = slug(project.name);
      if (!exact && name === want) exact = project;
      if (!start && (name.indexOf(want) === 0 || want.indexOf(name) === 0)) start = project;
      if (!loose && name.indexOf(want) >= 0) loose = project;
    });
    return exact || start || loose;
  }

  function findCategory(arg) {
    var want = slug(tidy(arg));
    if (!want) return null;
    var match = null;
    categories.forEach(function (category) {
      if (!match && (slug(category) === want || slug(category).indexOf(want) === 0)) match = category;
    });
    return match;
  }

  /* ---------- output ---------- */
  function line(className) {
    var el = document.createElement("p");
    el.className = className;
    return el;
  }

  function echo(command) {
    var el = line("t-line");
    var prompt = document.createElement("span");
    prompt.className = "p";
    prompt.textContent = "$";
    var cmd = document.createElement("span");
    cmd.className = "cmd";
    cmd.textContent = command;
    el.appendChild(prompt);
    el.appendChild(document.createTextNode(" "));
    el.appendChild(cmd);
    return el;
  }

  function say(message) {
    var el = line("t-out");
    el.textContent = message;
    return el;
  }

  function sayLink(message, href) {
    var el = line("t-out");
    el.appendChild(document.createTextNode(message + " "));
    var link = document.createElement("a");
    link.className = "t-link";
    link.href = href;
    link.textContent = href;
    if (/^https?:/i.test(href)) {
      link.target = "_blank";
      link.rel = "noopener";
    }
    el.appendChild(link);
    return el;
  }

  function smooth() {
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return reduce ? "auto" : "smooth";
  }

  /* ---------- commands ---------- */
  commands.help = function () {
    return [
      say("help - this list"),
      say("whoami - who runs this site"),
      say("ls [category] - list the categories, or the projects in one"),
      say("cat <project> - read a project's description"),
      say("cd <project> - open a project, or scroll to a category"),
      say("theme [light|dark] - flip the light/dark switch"),
      say("about - open the about page"),
      say("github - open github.com/brentcrude"),
      say("clear - wipe this log")
    ];
  };

  commands.whoami = function () {
    return [
      say(
        "brentcrude - small, local-first software that runs in your browser: " +
          projects.length + " projects in " + categories.length + " categories, no accounts, no backend."
      )
    ];
  };

  commands.ls = function (arg) {
    if (!tidy(arg)) {
      var out = [say("projects/")];
      categories.forEach(function (category) {
        var count = projects.filter(function (p) {
          return p.category === category;
        }).length;
        out.push(say("  " + category + "/ (" + count + ")"));
      });
      out.push(say("try: ls games, or cd tools"));
      return out;
    }
    var category = findCategory(arg);
    if (category) {
      return projects
        .filter(function (p) {
          return p.category === category;
        })
        .map(function (p) {
          return say(p.path + "  " + p.name + " - " + p.status);
        });
    }
    var project = findProject(arg);
    if (project) return [say(project.path + "  " + project.status)];
    return [say("ls: no such category: " + tidy(arg) + " (try: " + categories.join(", ") + ")")];
  };

  commands.cat = function (arg) {
    if (!tidy(arg)) return [say("cat: which project? try: cat nissign")];
    var project = findProject(arg);
    if (!project) return [say("cat: no such project: " + tidy(arg) + " (try: ls)")];
    var out = [say(project.desc)];
    if (project.tags) out.push(say(project.tags));
    if (project.href) out.push(sayLink("open:", project.href));
    else out.push(say("no public page yet - " + project.status.toLowerCase()));
    return out;
  };

  function go(arg, verb) {
    if (!tidy(arg)) {
      location.hash = "projects";
      return [say("nothing in particular: taking you to the projects list.")];
    }
    var category = findCategory(arg);
    if (category) {
      location.hash = "cat-" + category;
      return [say("scrolled to " + category + "/")];
    }
    var project = findProject(arg);
    if (!project) return [say(verb + ": no such project: " + tidy(arg) + " (try: ls)")];
    if (project.href) {
      location.href = project.href;
      return [say("opening " + project.path + " ...")];
    }
    project.card.scrollIntoView({ behavior: smooth(), block: "center" });
    return [say(project.name + " has no page yet - here it is on the list.")];
  }

  commands.cd = function (arg) {
    return go(arg, "cd");
  };
  commands.open = function (arg) {
    return go(arg, "open");
  };

  commands.theme = function (arg) {
    var toggle = document.querySelector("[data-theme-toggle]");
    if (!toggle) return [say("theme: no switch on this page")];
    var want = slug(arg);
    if (want && want !== "light" && want !== "dark") return [say("theme: expected light or dark")];
    var now = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    var next = want || (now === "light" ? "dark" : "light");
    if (next !== now) toggle.click();
    return [say("theme: " + next)];
  };

  commands.about = function () {
    location.href = "/about/";
    return [say("opening /about/ ...")];
  };

  commands.github = function () {
    window.open("https://github.com/brentcrude", "_blank", "noopener");
    return [say("opening github.com/brentcrude ...")];
  };

  commands.clear = function () {
    log.textContent = "";
    return [];
  };

  commands.exit = function () {
    return [say("there is no exit - only a browser tab to close.")];
  };

  /* ---------- dispatch ---------- */
  function scrollToPrompt() {
    var box = term.getBoundingClientRect();
    if (box.top < 0 || box.bottom > window.innerHeight) {
      form.scrollIntoView({ block: "nearest" });
    }
  }

  function execute(raw) {
    var command = raw.trim();
    if (!command) return;

    past.push(command);
    at = past.length;
    draft = "";
    log.appendChild(echo(command));

    var parts = command.split(/\s+/);
    var name = parts[0].toLowerCase();
    var arg = parts.slice(1).join(" ");
    var fn = commands[name];

    if (name === "sudo") {
      log.appendChild(say("nice try - you are already root of your own browser."));
    } else if (name === "ls" || name === "cat" || name === "cd" || name === "open" || name === "theme") {
      (fn(arg) || []).forEach(function (node) {
        log.appendChild(node);
      });
    } else if (typeof fn === "function") {
      (fn() || []).forEach(function (node) {
        log.appendChild(node);
      });
    } else {
      log.appendChild(say(name + ": command not found (try: help)"));
    }

    scrollToPrompt();
  }

  /* ---------- wiring ---------- */
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var value = input.value;
    input.value = "";
    execute(value);
  });

  input.addEventListener("keydown", function (event) {
    if (event.key === "ArrowUp") {
      if (!past.length) return;
      event.preventDefault();
      if (at === past.length) draft = input.value;
      at = Math.max(0, at - 1);
      input.value = past[at];
    } else if (event.key === "ArrowDown") {
      if (!past.length || at === past.length) return;
      event.preventDefault();
      at = Math.min(past.length, at + 1);
      input.value = at === past.length ? draft : past[at];
    } else if (event.key === "Escape") {
      input.value = "";
    }
  });

  /* clicking anywhere in the window focuses the prompt - except on a link, or
     when the click is the end of a text selection */
  term.addEventListener("click", function (event) {
    if (event.target.closest && event.target.closest("a")) return;
    if (window.getSelection && String(window.getSelection()).length) return;
    input.focus();
  });
})();
