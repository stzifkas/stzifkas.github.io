const prose = document.querySelector(".prose");
const progress = document.querySelector(".reading-progress span");
function updateProgress() {
  const remaining = prose.getBoundingClientRect().bottom - window.innerHeight;
  const length = window.scrollY + remaining;
  const fraction = length > 0 ? Math.min(1, window.scrollY / length) : 1;
  progress.style.transform = "scaleX(" + fraction + ")";
}
window.addEventListener("scroll", updateProgress, { passive: true });
window.addEventListener("resize", updateProgress);
new ResizeObserver(updateProgress).observe(prose);

// Only add a tab stop when a keyboard reader needs to scroll sideways.
const scrolling = new ResizeObserver(entries => {
  for (const { target } of entries) {
    if (target.scrollWidth > target.clientWidth) target.tabIndex = 0;
    else target.removeAttribute("tabindex");
  }
});
for (const block of prose.querySelectorAll("pre, table")) scrolling.observe(block);

const sections = prose.querySelectorAll("h2[id], h3[id]");
const contents = document.querySelector(".contents");

if (sections.length > 1) {
  const links = contents.querySelector("nav");
  for (const section of sections) {
    const link = document.createElement("a");
    link.textContent = section.textContent;
    link.href = "#" + section.id;
    links.append(link);
  }
  contents.hidden = false;
  document.addEventListener("click", event => {
    if (!contents.querySelector("summary").contains(event.target)) contents.open = false;
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && contents.open) {
      contents.open = false;
      contents.querySelector("summary").focus();
    }
  });
}

for (const heading of sections) {
  const link = document.createElement("a");
  link.href = "#" + heading.id;
  link.className = "heading-anchor";
  link.setAttribute("aria-label", "Link to " + heading.textContent);
  link.textContent = "#";
  heading.append(link);
}

if (navigator.clipboard) {
  for (const block of prose.querySelectorAll("pre")) {
    const copy = document.createElement("button");
    copy.className = "copy";
    copy.textContent = "Copy";
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(block.innerText);
        copy.textContent = "Copied";
      } catch {
        copy.textContent = "Copy failed";
      }
      setTimeout(() => { copy.textContent = "Copy"; }, 1800);
    });
    const panel = document.createElement("div");
    panel.className = "code-panel";
    const language = block.closest(".highlighter-rouge")?.className.match(/language-([\w-]+)/)?.[1];
    if (language && language !== "plaintext") panel.dataset.language = language;
    block.replaceWith(panel);
    panel.append(block, copy);
  }
}
