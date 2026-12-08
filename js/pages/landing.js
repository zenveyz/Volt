/* Landing page: "Add to home screen" and the footer year. */
(function () {
  "use strict";
  var A = window.APP;
  var deferred = null;

  // Chrome / Edge fire this when the site can be installed (needs https or localhost).
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
  });

  var btn = document.getElementById("install");
  if (btn) {
    btn.addEventListener("click", function () {
      if (deferred) {
        deferred.prompt();
        deferred = null;
        return;
      }
      A.toast("Open your browser menu and choose “Add to Home Screen” or “Install app”");
    });
  }

  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
})();
