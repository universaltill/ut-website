// Pricing page: paper shows everything. The folds open before printing and go back after it.
// Folding itself is plain <details> and needs no script.
(function () {
  var opened = [];
  window.addEventListener("beforeprint", function () {
    opened = opened.concat(Array.prototype.slice.call(document.querySelectorAll(".pricing details:not([open])")));
    opened.forEach(function (d) { d.open = true; });
  });
  window.addEventListener("afterprint", function () {
    opened.forEach(function (d) { d.open = false; });
    opened = [];
  });
})();
