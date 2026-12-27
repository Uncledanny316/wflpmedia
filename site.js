// THE FLIP / WFLP Media static site script. No backend needed.
(function () {
  "use strict";

  var FEED = "https://anchor.fm/s/10d47e5d8/podcast/rss";

  function setupNav() {
    var toggle = document.querySelector(".nav-toggle");
    var nav = document.querySelector("#site-nav");
    if (!toggle || !nav) return;
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    nav.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function cleanText(s) {
    var div = document.createElement("div");
    div.innerHTML = String(s || "");
    var text = (div.textContent || "").replace(/\s+/g, " ").trim();
    // Keep visible copy free of em and en dashes.
    text = text.replace(/\s*\u2014\s*/g, ", ").replace(/\s*\u2013\s*/g, ": ");
    return text.replace(/\s+,/g, ",");
  }

  function fmtDate(s) {
    var d = new Date(s);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function render(list, sourceLabel) {
    var el = document.querySelector("#episode-list");
    var status = document.querySelector("#feed-status");
    var fallback = document.querySelector("#feed-fallback");
    if (!el || !status || !fallback) return;
    fallback.hidden = true;
    if (!list.length) return; // keep the episodes already in the page
    status.textContent = list.length === 1
      ? "1 episode from " + sourceLabel + "."
      : list.length + " episodes from " + sourceLabel + ".";
    el.innerHTML = list.slice(0, 8).map(function (ep) {
      var audio = ep.audio ? '<audio controls preload="none" src="' + esc(ep.audio) + '"></audio>' : "";
      return '<article class="episode">' +
        "<h4>" + esc(ep.title) + "</h4>" +
        '<p class="episode-meta">' + esc(ep.meta) + "</p>" +
        "<p>" + esc(ep.summary) + "</p>" +
        audio +
        "</article>";
    }).join("");
  }

  function parseFeed(xmlText) {
    var doc = new DOMParser().parseFromString(xmlText, "text/xml");
    if (doc.querySelector("parsererror")) throw new Error("Feed parse failed");
    return Array.prototype.map.call(doc.querySelectorAll("item"), function (item) {
      function txt(sel) {
        var n = item.querySelector(sel);
        return n ? (n.textContent || "").trim() : "";
      }
      var durNode = item.getElementsByTagName("itunes:duration")[0];
      var sumNode = item.getElementsByTagName("itunes:summary")[0];
      var enc = item.querySelector("enclosure");
      var title = cleanText(txt("title")) || "Untitled episode";
      var dur = durNode ? (durNode.textContent || "").trim() : "";
      var summary = cleanText(txt("description") || (sumNode ? sumNode.textContent : ""));
      var meta = [fmtDate(txt("pubDate")), dur].filter(Boolean).join(" \u00b7 ");
      return { title: title, summary: summary, audio: enc ? enc.getAttribute("url") || "" : "", meta: meta };
    });
  }

  function loadStatic() {
    return fetch("/episodes.json", { cache: "no-cache" })
      .then(function (r) {
        if (!r.ok) throw new Error("episodes.json failed");
        return r.json();
      })
      .then(function (data) {
        var eps = (data && data.episodes) || [];
        render(eps.map(function (e) {
          return { title: cleanText(e.title), summary: cleanText(e.summary), audio: e.audio, meta: e.meta };
        }), "the show feed");
      })
      .catch(function () {
        // The page already contains the latest episode in plain HTML, so leave it.
      });
  }

  function loadEpisodes() {
    var opts = { headers: { Accept: "application/rss+xml, text/xml" } };
    var timer = null;
    if (typeof AbortController !== "undefined") {
      var ctrl = new AbortController();
      opts.signal = ctrl.signal;
      timer = setTimeout(function () { ctrl.abort(); }, 8000);
    }
    fetch(FEED, opts)
      .then(function (r) {
        if (!r.ok) throw new Error("Feed request failed");
        return r.text();
      })
      .then(function (text) {
        if (timer) clearTimeout(timer);
        var eps = parseFeed(text);
        if (!eps.length) throw new Error("Feed empty");
        render(eps, "the live feed");
      })
      .catch(function () {
        if (timer) clearTimeout(timer);
        loadStatic();
      });
  }

  function setupInstall() {
    var btn = document.querySelector("#get-app-btn");
    var modal = document.querySelector("#app-modal");
    if (!btn || !modal) return;

    var card = modal.querySelector(".app-modal-card");
    var closeBtn = modal.querySelector(".app-modal-close");
    var deferredPrompt = null;
    var lastFocus = null;

    function isStandalone() {
      var standaloneDisplay = false;
      try {
        standaloneDisplay = window.matchMedia("(display-mode: standalone)").matches ||
          window.matchMedia("(display-mode: fullscreen)").matches ||
          window.matchMedia("(display-mode: minimal-ui)").matches;
      } catch (e) {}
      return standaloneDisplay || window.navigator.standalone === true;
    }

    function refreshButton() {
      btn.hidden = isStandalone();
    }

    function openModal() {
      lastFocus = document.activeElement;
      modal.hidden = false;
      document.body.classList.add("app-modal-open");
      (closeBtn || card).focus();
    }

    function closeModal() {
      if (modal.hidden) return;
      modal.hidden = true;
      document.body.classList.remove("app-modal-open");
      if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
    }

    window.addEventListener("beforeinstallprompt", function (event) {
      event.preventDefault();
      deferredPrompt = event;
      refreshButton();
    });

    window.addEventListener("appinstalled", function () {
      deferredPrompt = null;
      btn.hidden = true;
      closeModal();
    });

    btn.addEventListener("click", function () {
      if (deferredPrompt) {
        var promptEvent = deferredPrompt;
        deferredPrompt = null;
        try {
          var shown = promptEvent.prompt();
          if (shown && typeof shown.then === "function") {
            shown.then(function () {}, function () { openModal(); });
          }
        } catch (e) {
          openModal();
        }
        if (promptEvent.userChoice && typeof promptEvent.userChoice.then === "function") {
          promptEvent.userChoice.then(function () {}, function () {});
        }
        return;
      }
      openModal();
    });

    modal.addEventListener("click", function (event) {
      var t = event.target;
      if (t && t.closest && t.closest("[data-app-close]")) closeModal();
    });

    document.addEventListener("keydown", function (event) {
      if (modal.hidden) return;
      if (event.key === "Escape" || event.key === "Esc") {
        closeModal();
        return;
      }
      if (event.key === "Tab") {
        var focusable = modal.querySelectorAll("button, [href], [tabindex]:not([tabindex='-1'])");
        if (!focusable.length) return;
        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === card)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    try {
      var mq = window.matchMedia("(display-mode: standalone)");
      if (mq.addEventListener) mq.addEventListener("change", refreshButton);
      else if (mq.addListener) mq.addListener(refreshButton);
    } catch (e) {}

    refreshButton();

    if (navigator.serviceWorker) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("/sw.js").catch(function () {
          // Install still works through the instructions modal if this fails.
        });
      });
    }
  }

  function setupAskCoachDan() {
    var form = document.querySelector("#ask-coach-dan-form");
    if (!form) return;

    var ENDPOINT = "https://script.google.com/macros/s/AKfycbz5YFOlUMbQZ6tVHr38iywQA0gvHJ3Db5ngbj5jEW49s0bb-RC22PYVbHEVHah3NK5x/exec";
    var submitBtn = form.querySelector("#ask-submit");
    var status = document.querySelector("#ask-coach-dan-status");
    var defaultLabel = submitBtn ? submitBtn.textContent : "Send to Coach Dan";
    var sending = false;

    function fieldValue(name) {
      var field = form.elements.namedItem(name);
      return field && typeof field.value === "string" ? field.value.trim() : "";
    }

    function setStatus(kind, html) {
      if (!status) return;
      status.hidden = false;
      status.classList.remove("is-success", "is-error");
      if (kind) status.classList.add(kind);
      status.innerHTML = html;
    }

    function fallbackMessage() {
      return 'Something went wrong sending that. You can email <a href="mailto:danny@wflpmedia.com">danny@wflpmedia.com</a> or leave a voice message on <a href="https://www.speakpipe.com/theflip" target="_blank" rel="noopener noreferrer">SpeakPipe</a>.';
    }

    function setSending(isSending) {
      sending = isSending;
      if (!submitBtn) return;
      submitBtn.disabled = isSending;
      submitBtn.textContent = isSending ? "Sending..." : defaultLabel;
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (sending) return;
      if (typeof form.reportValidity === "function" && !form.reportValidity()) return;

      var payload = {
        reason: fieldValue("reason"),
        name: fieldValue("name"),
        email: fieldValue("email"),
        phone: fieldValue("phone"),
        fishStory: fieldValue("fishStory"),
        message: fieldValue("message"),
        website: fieldValue("website"),
        source: window.location.href
      };

      setSending(true);
      if (status) {
        status.hidden = true;
        status.textContent = "";
      }

      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      })
        .then(function (response) {
          return response.text().then(function (text) {
            return { ok: response.ok, text: text };
          });
        })
        .then(function (result) {
          var data = null;
          try {
            data = JSON.parse(result.text);
          } catch (e) {
            data = null;
          }
          if (data && data.ok === true) {
            form.reset();
            setStatus("is-success", "Thanks. Your message is on its way to Coach Dan.");
            return;
          }
          setStatus("is-error", fallbackMessage());
        })
        .catch(function () {
          setStatus("is-error", fallbackMessage());
        })
        .then(function () {
          setSending(false);
        });
    });
  }

  setupNav();
  loadEpisodes();
  setupInstall();
  setupAskCoachDan();
})();
