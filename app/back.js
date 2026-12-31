const backLink = document.querySelector(".back-link");
if (backLink) {
  backLink.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const entries = window.navigation?.entries();
    const previous = entries?.[window.navigation.currentEntry.index - 1];
    if (previous?.url && new URL(previous.url).origin === location.origin) {
      history.back();
      return;
    }
    if (!entries && history.length > 1) {
      history.back();
      return;
    }
    const parent = Array.from(document.querySelectorAll("#crumbs a")).at(-1);
    location.assign(parent?.href || backLink.href);
  });
}
