// Pricing page, phone layout only: the groups of the comparison table fold, the first one
// is open. Without this script, and on wider screens, every group is simply open.
(function () {
  var phone = window.matchMedia("(max-width: 720px)");
  var groups = document.querySelectorAll(".price-table tbody[data-group]");
  function set(body, button, open) {
    body.classList.toggle("is-folded", !open);
    button.setAttribute("aria-expanded", String(open));
  }
  function apply() {
    Array.prototype.forEach.call(groups, function (body, i) {
      var th = body.querySelector(".pt-group th");
      var button = th.querySelector("button");
      if (phone.matches && !button) {
        button = document.createElement("button");
        button.type = "button";
        while (th.firstChild) button.appendChild(th.firstChild);
        th.appendChild(button);
        button.addEventListener("click", function () { set(body, button, body.classList.contains("is-folded")); });
        set(body, button, i === 0);
      } else if (!phone.matches && button) {
        while (button.firstChild) th.insertBefore(button.firstChild, button);
        th.removeChild(button);
        body.classList.remove("is-folded");
      }
    });
  }
  apply();
  if (phone.addEventListener) phone.addEventListener("change", apply);
  else phone.addListener(apply);
})();
