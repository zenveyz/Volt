/* The app now does what these pages of the first website did: account, charging, booking, route, receipt, car, help.
   So they lead to the same screen of the app. To bring a page back, remove this script from its <head>. */
(function () {
  "use strict";
  var q = new URLSearchParams(location.search), st = q.get("station"), id = st && /^[\w-]+$/.test(st) ? "/" + st : "";
  var page = location.pathname.split("/").pop(), i = q.get("i");
  var to = {
    "account.html": "#wallet",
    "charging.html": "#charging" + id,
    "reserve.html": id ? "#book" + id : "#map",
    "route.html": id ? "#station" + id : "#map",
    "receipt.html": q.get("done") ? "#receipt/done" : /^\d+$/.test(i || "") ? "#receipt/" + i : "#history",
    "add-car.html": "#car",
    "help.html": q.get("tab") === "notify" ? "#notifications" : "#help"
  }[page];
  if (to) location.replace("mobile/" + to);
})();
