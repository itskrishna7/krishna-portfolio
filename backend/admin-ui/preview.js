const frame = document.querySelector("#portfolio-preview-frame");
const pageButtons = [...document.querySelectorAll("[data-preview-page]")];
const releaseId = window.location.pathname.split("/").filter(Boolean).at(-1);
const previewBase = `/admin/preview/${encodeURIComponent(releaseId)}/site`;

const selectPage = (page) => {
  frame.src = `${previewBase}/${page}`;
  pageButtons.forEach((button) => {
    if (button.dataset.previewPage === page) {
      button.setAttribute("aria-current", "page");
    } else {
      button.removeAttribute("aria-current");
    }
  });
};

pageButtons.forEach((button) => {
  button.addEventListener("click", () => selectPage(button.dataset.previewPage));
});

selectPage("index.html");
