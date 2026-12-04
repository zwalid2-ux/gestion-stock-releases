/* STOKY Pro landing page: language switch, mockup tabs, latest-release download. */
(function () {
  "use strict";

  var REPO = "zwalid2-ux/gestion-stock-releases";
  var API = "https://api.github.com/repos/" + REPO + "/releases/latest";
  var CACHE_KEY = "stoky-latest-release";
  var CACHE_MS = 10 * 60 * 1000;
  var STABLE_ASSET = "STOKY-Pro-Setup.exe";
  var VERSIONED_ASSET = /^GestionStock-Setup-.*\.exe$/i;

  var dict = window.STOKY_I18N || { ar: {}, fr: {} };
  var lang = "fr";
  var release = null;

  function $(id) { return document.getElementById(id); }
  function t(key, vars) {
    var s = (dict[lang] && dict[lang][key]) || (dict.fr && dict.fr[key]) || "";
    if (vars) Object.keys(vars).forEach(function (k) { s = s.replace("{" + k + "}", vars[k]); });
    return s;
  }

  /* ---------- Language ---------- */
  var nodes = Array.prototype.slice.call(document.querySelectorAll("[data-i18n]"));
  var frHtml = nodes.map(function (n) { return n.innerHTML; });
  var frTitle = document.title;
  var metaDesc = document.querySelector('meta[name="description"]');
  var frDesc = metaDesc ? metaDesc.content : "";

  function applyLang(next) {
    lang = next === "ar" ? "ar" : "fr";
    var root = document.documentElement;
    root.lang = lang;
    root.dir = lang === "ar" ? "rtl" : "ltr";
    nodes.forEach(function (n, i) {
      var key = n.getAttribute("data-i18n");
      n.innerHTML = lang === "ar" && dict.ar[key] ? dict.ar[key] : frHtml[i];
    });
    document.title = lang === "ar" ? dict.ar["doc.title"] : frTitle;
    if (metaDesc) metaDesc.content = lang === "ar" ? dict.ar["doc.description"] : frDesc;
    var btn = $("langToggle");
    btn.textContent = lang === "ar" ? "FR" : "ع";
    btn.setAttribute("lang", lang === "ar" ? "fr" : "ar");
    btn.setAttribute("aria-label", t("lang.switch"));
    try { localStorage.setItem("stoky-lang", lang); } catch (e) { /* private mode */ }
    renderRelease();
    renderContact();
  }

  $("langToggle").addEventListener("click", function () { applyLang(lang === "ar" ? "fr" : "ar"); });

  /* ---------- Mockup tabs ---------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
  function selectTab(tab, focus) {
    tabs.forEach(function (x) {
      var on = x === tab;
      x.setAttribute("aria-selected", on ? "true" : "false");
      x.tabIndex = on ? 0 : -1;
      $(x.getAttribute("aria-controls")).hidden = !on;
    });
    var which = tab.id.replace("tab-", "");
    document.querySelectorAll(".side span").forEach(function (s) {
      s.classList.toggle("on", s.getAttribute("data-for") === which);
    });
    if (focus) tab.focus();
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener("click", function () { selectTab(tab); });
    tab.addEventListener("keydown", function (e) {
      var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (document.documentElement.dir === "rtl") d = -d;
      if (e.key === "Home") { selectTab(tabs[0], true); e.preventDefault(); }
      else if (e.key === "End") { selectTab(tabs[tabs.length - 1], true); e.preventDefault(); }
      else if (d) { selectTab(tabs[(i + d + tabs.length) % tabs.length], true); e.preventDefault(); }
    });
  });

  /* ---------- Latest release ---------- */
  function pickAsset(assets) {
    var list = assets || [];
    for (var i = 0; i < list.length; i++) if (list[i].name === STABLE_ASSET) return list[i];
    for (var j = 0; j < list.length; j++) if (VERSIONED_ASSET.test(list[j].name)) return list[j];
    return null;
  }

  function slim(json) {
    var asset = pickAsset(json.assets);
    return {
      version: String(json.tag_name || "").replace(/^v/i, ""),
      date: json.published_at,
      page: json.html_url,
      body: json.body || "",
      url: asset ? asset.browser_download_url : null,
      size: asset ? asset.size : null,
      sha: asset && /^sha256:/i.test(asset.digest || "") ? asset.digest.slice(7) : null
    };
  }

  function loadRelease() {
    try {
      var cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
      if (cached && Date.now() - cached.at < CACHE_MS) return Promise.resolve(cached.data);
    } catch (e) { /* ignore */ }
    return fetch(API, { headers: { Accept: "application/vnd.github+json" } })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (json) {
        var data = slim(json);
        try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data: data })); } catch (e) { /* ignore */ }
        return data;
      });
  }

  function show(id, text) {
    var el = $(id);
    el.textContent = text || "";
    el.hidden = !text;
  }

  function renderRelease() {
    if (!release) return;
    var locale = lang === "ar" ? "ar-DZ" : "fr-FR";
    if (release.url) {
      document.querySelectorAll(".js-download").forEach(function (a) { a.href = release.url; });
    } else if (release.page) {
      document.querySelectorAll(".js-download").forEach(function (a) { a.href = release.page; });
    }
    show("metaVersion", release.version ? t("meta.version", { v: release.version }) : "");
    show("metaSize", release.size ? t("meta.size", {
      s: (release.size / 1048576).toLocaleString(locale, { maximumFractionDigits: 0 })
    }) : "");
    var when = release.date ? new Date(release.date) : null;
    show("metaDate", when && !isNaN(when) ? t("meta.date", {
      d: when.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })
    }) : "");
    if (release.sha) {
      $("shaValue").textContent = release.sha;
      $("integrity").hidden = false;
    }
    renderNotes(locale, when);
  }

  /* Minimal, safe Markdown: headings, lists, paragraphs, **bold**, `code`, [links](https://…). */
  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener">$1</a>');
  }
  function markdown(src) {
    var out = [], inList = false, para = [];
    function flushPara() { if (para.length) { out.push("<p>" + inline(para.join(" ")) + "</p>"); para = []; } }
    function closeList() { if (inList) { out.push("</ul>"); inList = false; } }
    src.replace(/\r/g, "").split("\n").forEach(function (line) {
      var m;
      if (/^\s*$/.test(line)) { flushPara(); closeList(); }
      else if ((m = /^#\s+/.exec(line))) { flushPara(); closeList(); /* release title: shown in the header */ }
      else if ((m = /^#{2,6}\s+(.*)$/.exec(line))) { flushPara(); closeList(); out.push("<h4>" + inline(m[1]) + "</h4>"); }
      else if ((m = /^\s*[-*]\s+(.*)$/.exec(line))) { flushPara(); if (!inList) { out.push("<ul>"); inList = true; } out.push("<li>" + inline(m[1]) + "</li>"); }
      else { closeList(); para.push(line.trim()); }
    });
    flushPara(); closeList();
    return out.join("");
  }

  function renderNotes(locale, when) {
    var box = $("releaseNotes");
    if (!release.body && !release.version) return;
    var head = '<div class="notes-head"><h3 dir="ltr">STOKY Pro ' + esc(release.version) + "</h3>" +
      (when && !isNaN(when) ? '<time datetime="' + esc(release.date) + '">' +
        esc(when.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })) + "</time>" : "") +
      "</div>";
    box.innerHTML = head + '<div class="body" dir="auto">' + markdown(release.body) + "</div>" +
      '<button type="button" class="more">' + esc(t("news.more")) + "</button>";
    var body = box.querySelector(".body"), more = box.querySelector(".more");
    if (body.scrollHeight <= 380) { body.classList.add("open"); more.remove(); return; }
    more.addEventListener("click", function () {
      var open = body.classList.toggle("open");
      more.textContent = t(open ? "news.less" : "news.more");
    });
  }

  $("copySha").addEventListener("click", function () {
    var btn = this, value = $("shaValue").textContent;
    if (!navigator.clipboard || !value) return;
    navigator.clipboard.writeText(value).then(function () {
      btn.textContent = t("sha.copied");
      setTimeout(function () { btn.textContent = lang === "ar" ? dict.ar["sha.copy"] : "Copier"; }, 1600);
    });
  });

  /* ---------- Contact ---------- */
  function renderContact() {
    var c = window.STOKY_CONTACT || {};
    var links = [];
    var wa = String(c.whatsapp || "").replace(/\D/g, "");
    if (wa) links.push(["https://wa.me/" + wa, t("contact.whatsapp")]);
    if (c.phone) links.push(["tel:" + String(c.phone).replace(/[^\d+]/g, ""), t("contact.phone") + " · " + c.phone]);
    if (c.email) links.push(["mailto:" + c.email, c.email]);
    if (/^https:\/\//.test(c.facebook || "")) links.push([c.facebook, t("contact.facebook")]);
    var box = $("contactLinks");
    box.textContent = "";
    links.forEach(function (l) {
      var a = document.createElement("a");
      a.href = l[0];
      a.textContent = l[1];
      a.dir = "auto";
      if (/^https:/.test(l[0])) { a.target = "_blank"; a.rel = "noopener"; }
      box.appendChild(a);
    });
    $("contact").hidden = links.length === 0;
  }

  /* ---------- Start ---------- */
  $("year").textContent = String(new Date().getFullYear());
  var saved = null;
  try { saved = localStorage.getItem("stoky-lang"); } catch (e) { /* ignore */ }
  var asked = (/[?&]lang=(ar|fr)\b/.exec(location.search) || [])[1];
  var initial = asked || saved || (/^ar\b/i.test(navigator.language || "") ? "ar" : "fr");
  applyLang(initial);

  loadRelease().then(function (data) { release = data; renderRelease(); })
    .catch(function () { /* keep the static link to the latest release page */ });
})();
