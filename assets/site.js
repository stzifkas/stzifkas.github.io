const menu = document.getElementById("menu-button");
const navigation = document.getElementById("navigation");

function setMenu(open) {
  menu.setAttribute("aria-expanded", open);
  navigation.classList.toggle("open", open);
  if (open) navigation.querySelector("a").focus();
}

menu.hidden = false;
menu.addEventListener("click", () => setMenu(!navigation.classList.contains("open")));
document.addEventListener("click", event => {
  if (!menu.contains(event.target)) setMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && navigation.classList.contains("open")) {
    setMenu(false);
    menu.focus();
  }
});

// Search titles, subjects and descriptions without fetching a separate index.
const dialog = document.getElementById("search");
const openSearch = document.getElementById("open-search");
const input = dialog.querySelector("input");
const message = dialog.querySelector("[role=status]");
const results = Array.from(dialog.querySelectorAll("li"));
const normalize = text => text.toLowerCase().replace(/['’]/g, "");

function filterSearch() {
  const query = normalize(input.value.trim());
  const words = query.split(/\s+/);
  let count = 0;
  for (const result of results) {
    const text = normalize(result.textContent + " " + result.dataset.keywords);
    result.hidden = !words.every(word => text.includes(word));
    if (!result.hidden) count++;
  }
  message.textContent = !query ? "Recent writing" : count === 0
    ? "No matches. Try a different topic or title."
    : count === 1 ? "1 result" : count + " results";
  dialog.querySelector("ul").scrollTop = 0;
}

function showSearch() {
  setMenu(false);
  input.value = "";
  filterSearch();
  dialog.showModal();
  input.focus();
}

dialog.querySelector("button").addEventListener("click", () => dialog.close());
openSearch.hidden = false;
openSearch.addEventListener("click", showSearch);
input.addEventListener("input", filterSearch);
dialog.querySelector("form").addEventListener("submit", event => {
  event.preventDefault();
  dialog.querySelector("li:not([hidden]) a")?.click();
});
dialog.addEventListener("click", event => {
  if (event.target === dialog) dialog.close();
});
dialog.addEventListener("keydown", event => {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  event.preventDefault();
  const links = [input, ...dialog.querySelectorAll("li:not([hidden]) a")];
  const next = links.indexOf(document.activeElement) + (event.key === "ArrowDown" ? 1 : -1);
  links[(next + links.length) % links.length].focus();
});
document.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    if (dialog.open) dialog.close();
    else showSearch();
  }
});

const archive = document.querySelector(".archive");
if (archive) {
  const select = archive.querySelector("select");
  const list = archive.querySelector("ul");
  const controls = archive.querySelector(".archive-controls");
  const buttons = controls.querySelectorAll("button[data-view]");

  function setView(view) {
    list.dataset.view = view;
    for (const button of buttons) button.setAttribute("aria-pressed", button.dataset.view === view);
  }

  function applyTopic() {
    const topic = select.value;
    let count = 0;
    for (const entry of list.children) {
      entry.hidden = topic && !entry.dataset.topics.split("|").includes(topic);
      const label = entry.querySelector(".topic");
      if (label) label.textContent = topic || entry.dataset.topics.split("|")[0];
      if (!entry.hidden) count++;
    }
    controls.querySelector(".filter span").textContent = select.selectedOptions[0].text;
    archive.querySelector("[role=status]").textContent = count + (count === 1 ? " post" : " posts");
  }

  for (const button of buttons) {
    button.addEventListener("click", () => {
      setView(button.dataset.view);
      try { localStorage.setItem("writing-view", button.dataset.view); } catch {}
    });
  }
  try {
    if (localStorage.getItem("writing-view") === "grid") setView("grid");
  } catch {}
  select.addEventListener("change", applyTopic);
  window.addEventListener("pageshow", applyTopic);
  controls.hidden = false;
}
