// Home tab buttons: each presses a control the panel already has.
(function () {
  var targets = ['.tab[data-tab="tracker"]', "#settings-button", "#reload-button"];
  document.querySelectorAll("#tab-home .menu button").forEach(function (b, i) {
    b.addEventListener("click", function () { document.querySelector(targets[i]).click(); });
  });
})();
