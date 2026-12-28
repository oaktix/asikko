/* Asikko website embed. Swaps the fallback link for the ticket form once it is
   ready; if anything fails, the link simply stays. */
(function () {
  "use strict";
  if (window.__asikkoEmbed) return window.__asikkoEmbed();
  var script = document.currentScript;
  var ORIGIN = script && script.src ? new URL(script.src).origin : "https://asikko.com";
  var READY_TIMEOUT = 10000;
  // The site may redirect between example.com and www.example.com, so the form can
  // answer from either. Both are ours; any other origin is ignored.
  function bare(origin) { return origin.replace("://www.", "://"); }

  function mount(box) {
    var id = box.getAttribute("data-asikko-embed");
    if (!id || box.__asikko) return;
    box.__asikko = true;
    var fallback = Array.prototype.slice.call(box.childNodes);
    var frame = document.createElement("iframe");
    frame.src = ORIGIN + "/embed/" + encodeURIComponent(id);
    frame.title = "Get tickets on Asikko";
    frame.style.cssText = "display:block;width:100%;height:0;border:0;visibility:hidden;color-scheme:light";
    var ready = false;
    var timer = setTimeout(function () {
      if (ready) return;
      window.removeEventListener("message", onMessage);
      frame.remove();
    }, READY_TIMEOUT);

    function onMessage(e) {
      if (bare(e.origin) !== bare(ORIGIN) || e.source !== frame.contentWindow || !e.data) return;
      if (e.data.type === "asikko:ready" && !ready) {
        ready = true;
        clearTimeout(timer);
        fallback.forEach(function (n) { if (n.parentNode === box) box.removeChild(n); });
        frame.style.visibility = "visible";
      }
      if (e.data.type === "asikko:resize") {
        var h = Number(e.data.height);
        if (h > 0 && h < 20000) frame.style.height = Math.ceil(h) + "px";
      }
    }
    window.addEventListener("message", onMessage);
    box.appendChild(frame);
  }

  function scan() {
    document.querySelectorAll("[data-asikko-embed]").forEach(function (box) {
      if (box.__asikkoSeen) return;
      box.__asikkoSeen = true;
      if (!("IntersectionObserver" in window)) return mount(box);
      var io = new IntersectionObserver(function (entries) {
        if (entries.some(function (x) { return x.isIntersecting; })) {
          io.disconnect();
          mount(box);
        }
      }, { rootMargin: "600px" });
      io.observe(box);
    });
  }
  window.__asikkoEmbed = scan;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", scan);
  scan();
})();
