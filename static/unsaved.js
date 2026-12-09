// Prévient avant de quitter une saisie modifiée et non enregistrée. Sans JS, rien ne
// change : le formulaire marche pareil.
(() => {
  for (const form of document.querySelectorAll("form[data-unsaved]")) {
    let dirty = false;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    form.addEventListener("input", () => {
      if (dirty) return;
      dirty = true;
      window.addEventListener("beforeunload", warn);
    });
    form.addEventListener("submit", () => {
      dirty = false;
      window.removeEventListener("beforeunload", warn);
    });
  }
})();
