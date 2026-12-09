// Prévient avant de quitter une saisie modifiée et non enregistrée. Sans JS, rien ne
// change : le formulaire marche pareil. data-unsaved="dirty" : la page revient d’un
// envoi refusé, ses valeurs ne sont pas enregistrées.
(() => {
  for (const form of document.querySelectorAll("form[data-unsaved]")) {
    let dirty = false;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const arm = () => {
      if (dirty) return;
      dirty = true;
      window.addEventListener("beforeunload", warn);
    };
    if (form.dataset.unsaved === "dirty") arm();
    form.addEventListener("input", arm);
    form.addEventListener("submit", (e) => {
      // Un bouton avec sa propre action (« Supprimer ») ignore les autres champs :
      // l’alerte reste armée.
      if (e.submitter?.hasAttribute("formaction")) return;
      dirty = false;
      window.removeEventListener("beforeunload", warn);
    });
  }
})();
