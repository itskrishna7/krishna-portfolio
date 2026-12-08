const state = {
  csrfToken: null,
  admin: null,
  releases: [],
  revisions: [],
  release: null,
  content: null
};

const elements = {
  loginPanel: document.querySelector("#login-panel"),
  workspace: document.querySelector("#workspace"),
  loginForm: document.querySelector("#login-form"),
  logoutButton: document.querySelector("#logout-button"),
  welcomeTitle: document.querySelector("#welcome-title"),
  notice: document.querySelector("#notice"),
  releaseSelect: document.querySelector("#release-select"),
  rollbackSelect: document.querySelector("#rollback-select"),
  revisionSelect: document.querySelector("#revision-select"),
  previewButton: document.querySelector("#preview-button"),
  draftForm: document.querySelector("#draft-form"),
  draftLabel: document.querySelector("#draft-label"),
  refreshButton: document.querySelector("#refresh-button"),
  publishButton: document.querySelector("#publish-button"),
  rollbackButton: document.querySelector("#rollback-button"),
  refreshRevisionsButton: document.querySelector("#refresh-revisions-button"),
  restoreRevisionButton: document.querySelector("#restore-revision-button"),
  deleteDraftButton: document.querySelector("#delete-draft-button"),
  releaseState: document.querySelector("#release-state"),
  contentJson: document.querySelector("#content-json"),
  saveButton: document.querySelector("#save-button"),
  saveVisualButton: document.querySelector("#save-visual-button"),
  visualControls: document.querySelector("#visual-controls"),
  previewCard: document.querySelector("#preview-card"),
  tabs: [...document.querySelectorAll(".tab")],
  panels: [...document.querySelectorAll(".editor-panel")]
};

const themeFields = [
  ["primary_background_color", "Primary background", "color"],
  ["secondary_background_color", "Secondary background", "color"],
  ["primary_text_color", "Primary text", "color"],
  ["secondary_text_color", "Supporting text", "color"],
  ["muted_text_color", "Muted text", "color"],
  ["accent_color", "Accent", "color"],
  ["highlight_color", "Highlight", "color"],
  ["border_color", "Borders", "color"],
  ["card_background_color", "Card surface", "color"],
  ["button_background_color", "Button background", "color"],
  ["heading_font", "Heading font", "font"],
  ["body_font", "Body font", "font"],
  ["accent_font", "Accent font", "font"],
  ["card_radius_px", "Card radius", "range", 0, 40, 1],
  ["border_intensity", "Border intensity", "range", 0, 1, 0.01],
  ["card_surface", "Card surface style", "surface"],
  ["section_spacing_px", "Section spacing", "range", 16, 160, 1]
];

const backgroundFields = [
  ["particle_count_desktop", "Desktop particle count", "range", 120, 520, 1],
  ["particle_count_mobile", "Mobile particle count", "range", 40, 180, 1],
  ["particle_speed_multiplier", "Particle speed", "range", 0.25, 2, 0.01],
  ["connection_distance_multiplier", "Connection distance", "range", 0.5, 1.5, 0.01],
  ["glow_intensity", "Particle glow", "range", 0, 1, 0.01],
  ["parallax_strength", "Mouse interaction", "range", 0, 1, 0.01],
  ["background_opacity", "Background opacity", "range", 0, 1, 0.01],
  ["palette_key", "Background palette", "palette"]
];

const setNotice = (message, isError = false) => {
  elements.notice.textContent = message;
  elements.notice.classList.toggle("is-error", isError);
};

const apiRequest = async (path, options = {}) => {
  const headers = new Headers(options.headers || {});
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  if (options.method && options.method !== "GET" && state.csrfToken) {
    headers.set("X-CSRF-Token", state.csrfToken);
  }
  const response = await fetch(`/api/v1${path}`, {
    ...options,
    headers,
    credentials: "include"
  });
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.error?.message || `Request failed with status ${response.status}.`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return body;
};

const showAuthenticatedWorkspace = () => {
  elements.loginPanel.hidden = true;
  elements.workspace.hidden = false;
  elements.logoutButton.hidden = false;
  elements.welcomeTitle.textContent = `Welcome, ${state.admin.displayName || state.admin.email}`;
};

const showLogin = () => {
  state.csrfToken = null;
  state.admin = null;
  state.release = null;
  state.content = null;
  elements.loginPanel.hidden = false;
  elements.workspace.hidden = true;
  elements.logoutButton.hidden = true;
};

const renderReleaseOptions = () => {
  const activeReleaseId = state.release?.id;
  elements.releaseSelect.replaceChildren();
  elements.rollbackSelect.replaceChildren();
  for (const release of state.releases) {
    const option = document.createElement("option");
    option.value = release.id;
    option.textContent = `${release.label} · ${release.status}`;
    elements.releaseSelect.append(option);

    if (release.status === "archived") {
      const archivedOption = document.createElement("option");
      archivedOption.value = release.id;
      archivedOption.textContent = `${release.label} · archived`;
      elements.rollbackSelect.append(archivedOption);
    }
  }
  if ([...elements.releaseSelect.options].some((option) => option.value === activeReleaseId)) {
    elements.releaseSelect.value = activeReleaseId;
  }
  const canEdit = state.admin?.roles?.some((role) => ["owner", "administrator", "editor"].includes(role));
  const canPublish = state.admin?.roles?.some((role) => ["owner", "administrator", "publisher"].includes(role));
  const canPreview = state.admin?.roles?.some((role) =>
    ["owner", "administrator", "editor", "publisher"].includes(role)
  );
  elements.draftForm.querySelector("button").disabled = Boolean(state.releases.find((item) => item.status === "draft")) ||
    !state.admin?.roles?.some((role) => ["owner", "administrator", "editor", "publisher"].includes(role));
  elements.publishButton.disabled = state.release?.status !== "draft" || !canPublish;
  elements.previewButton.disabled = state.release?.status !== "draft" || !canPreview;
  elements.saveButton.disabled = state.release?.status !== "draft" || !canEdit;
  elements.saveVisualButton.disabled = state.release?.status !== "draft" || !canEdit;
  elements.rollbackButton.disabled = elements.rollbackSelect.options.length === 0 || !canPublish;
  elements.deleteDraftButton.disabled = state.release?.status !== "draft" || !canEdit;
  elements.restoreRevisionButton.disabled = state.release?.status !== "draft" || !state.revisions.length || !canEdit;
  elements.refreshRevisionsButton.disabled = !state.release;
};

const loadReleases = async (preferredId) => {
  const result = await apiRequest("/admin/releases");
  state.releases = result.releases;
  renderReleaseOptions();
  const selected = state.releases.find((item) => item.id === preferredId)
    || state.releases.find((item) => item.status === "draft")
    || state.releases.find((item) => item.status === "published")
    || null;
  if (selected) {
    state.release = selected;
    elements.releaseSelect.value = selected.id;
    await loadRelease(selected.id);
  } else {
    state.release = null;
    state.content = null;
    elements.contentJson.value = "";
    elements.visualControls.replaceChildren();
    updateReleaseControls();
  }
};

const updateReleaseControls = () => {
  const release = state.release;
  elements.releaseState.textContent = release
    ? `${release.label} · ${release.status}`
    : "No release selected";
  const canEdit = state.admin?.roles?.some((role) => ["owner", "administrator", "editor"].includes(role));
  const canPublish = state.admin?.roles?.some((role) => ["owner", "administrator", "publisher"].includes(role));
  const canPreview = state.admin?.roles?.some((role) =>
    ["owner", "administrator", "editor", "publisher"].includes(role)
  );
  elements.publishButton.disabled = release?.status !== "draft" || !canPublish;
  elements.previewButton.disabled = release?.status !== "draft" || !canPreview;
  elements.saveButton.disabled = release?.status !== "draft" || !canEdit;
  elements.saveVisualButton.disabled = release?.status !== "draft" || !canEdit;
  elements.contentJson.readOnly = release?.status !== "draft" || !canEdit;
  renderReleaseOptions();
};

const loadRelease = async (releaseId) => {
  if (!releaseId) return;
  const result = await apiRequest(`/admin/releases/${encodeURIComponent(releaseId)}/content`);
  state.release = result.release;
  state.content = result.content;
  await loadRevisions();
  elements.contentJson.value = JSON.stringify(state.content, null, 2);
  updateReleaseControls();
  renderVisualControls();
};

const loadRevisions = async () => {
  elements.revisionSelect.replaceChildren();
  state.revisions = [];
  if (!state.release) return;
  const result = await apiRequest(`/admin/releases/${encodeURIComponent(state.release.id)}/revisions`);
  state.revisions = result.revisions;
  for (const revision of state.revisions) {
    const option = document.createElement("option");
    option.value = revision.id;
    option.textContent = `${new Date(revision.created_at).toLocaleString()} · ${revision.checksum_sha256.slice(0, 10)}`;
    elements.revisionSelect.append(option);
  }
  elements.restoreRevisionButton.disabled = state.release.status !== "draft" || !state.revisions.length;
};

const parseEditorDocument = () => {
  let content;
  try {
    content = JSON.parse(elements.contentJson.value);
  } catch {
    throw new Error("The content editor does not contain valid JSON.");
  }
  if (!content || typeof content !== "object" || Array.isArray(content)) {
    throw new Error("The content document must be a JSON object.");
  }
  return content;
};

const saveContent = async () => {
  if (state.release?.status !== "draft") throw new Error("Only draft releases can be edited.");
  const content = parseEditorDocument();
  await apiRequest(`/admin/releases/${encodeURIComponent(state.release.id)}/content`, {
    method: "PUT",
    body: JSON.stringify({ content })
  });
  state.content = content;
  renderVisualControls();
  setNotice("Draft saved. It is not public until you publish it.");
};

const makeControl = (key, labelText, type, config, value, onChange) => {
  const wrapper = document.createElement("div");
  wrapper.className = "control";
  const label = document.createElement("label");
  label.htmlFor = `setting-${key}`;
  label.textContent = labelText;
  const input = document.createElement(type === "surface" || type === "font" || type === "palette" ? "select" : "input");
  input.id = `setting-${key}`;
  input.disabled = state.release?.status !== "draft" ||
    !state.admin?.roles?.some((role) => ["owner", "administrator", "editor"].includes(role));

  if (type === "color") {
    input.type = "color";
    input.value = /^#[0-9a-f]{6}$/i.test(value || "") ? value : "#000000";
  } else if (type === "range") {
    input.type = "range";
    input.min = String(config[0]);
    input.max = String(config[1]);
    input.step = String(config[2]);
    input.value = String(value ?? config[0]);
  } else {
    const choices = type === "font"
      ? ["Space Grotesk", "Inter", "JetBrains Mono"]
      : type === "surface"
        ? ["solid", "translucent"]
        : ["chromatic-dimension"];
    for (const choice of choices) {
      const option = document.createElement("option");
      option.value = choice;
      option.textContent = choice;
      input.append(option);
    }
    input.value = choices.includes(value) ? value : choices[0];
  }

  const output = document.createElement("span");
  output.className = "control-value";
  const updateOutput = () => {
    output.textContent = type === "range" ? input.value : "";
  };
  input.addEventListener("input", () => {
    onChange(type === "range" ? Number(input.value) : input.value);
    updateOutput();
  });
  input.addEventListener("change", () => onChange(type === "range" ? Number(input.value) : input.value));
  updateOutput();
  wrapper.append(label, input, output);
  return wrapper;
};

const applyPreview = () => {
  const theme = state.content?.theme;
  const background = state.content?.background;
  if (!theme) return;
  const preview = elements.previewCard;
  const safeColor = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || "") ? value : fallback;
  preview.style.setProperty("--preview-background", safeColor(theme.primary_background_color, "#111827"));
  preview.style.setProperty("--preview-card", safeColor(theme.card_background_color, "#102f32"));
  preview.style.setProperty("--preview-text", safeColor(theme.primary_text_color, "#f4ede4"));
  preview.style.setProperty("--preview-muted", safeColor(theme.secondary_text_color, "#b8b5b0"));
  preview.style.setProperty("--preview-accent", safeColor(theme.accent_color, "#d9b77e"));
  preview.style.setProperty("--preview-border", safeColor(theme.border_color, "#c77b52"));
  preview.style.setProperty("--preview-radius", `${Number(theme.card_radius_px ?? 20)}px`);
  preview.dataset.particleCount = String(background?.particle_count_desktop || "");
};

const renderVisualControls = () => {
  elements.visualControls.replaceChildren();
  if (!state.content) return;
  const groups = [
    ["Theme", "theme", themeFields],
    ["WebGL background", "background", backgroundFields]
  ];
  for (const [headingText, groupKey, fields] of groups) {
    const heading = document.createElement("h4");
    heading.textContent = headingText;
    heading.className = "control-group-heading";
    elements.visualControls.append(heading);
    for (const [key, label, type, ...config] of fields) {
      const group = state.content[groupKey];
      if (!group) continue;
      const control = makeControl(key, label, type, config, group[key], (value) => {
        group[key] = value;
        elements.contentJson.value = JSON.stringify(state.content, null, 2);
        applyPreview();
      });
      elements.visualControls.append(control);
    }
  }
  applyPreview();
};

elements.loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setNotice("");
  const form = new FormData(elements.loginForm);
  try {
    const result = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: form.get("email"),
        password: form.get("password")
      })
    });
    state.csrfToken = result.csrfToken;
    state.admin = result.admin;
    elements.loginForm.reset();
    showAuthenticatedWorkspace();
    await loadReleases();
    setNotice("Signed in. Draft edits remain private until published.");
  } catch (error) {
    setNotice(error.message, true);
  }
});

elements.logoutButton.addEventListener("click", async () => {
  try {
    await apiRequest("/auth/logout", { method: "POST" });
    showLogin();
    setNotice("Signed out.");
  } catch (error) {
    setNotice(error.message, true);
  }
});

elements.releaseSelect.addEventListener("change", async () => {
  try {
    await loadRelease(elements.releaseSelect.value);
    setNotice("");
  } catch (error) {
    setNotice(error.message, true);
  }
});

elements.draftForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const result = await apiRequest("/admin/releases", {
      method: "POST",
      body: JSON.stringify({ label: elements.draftLabel.value })
    });
    elements.draftForm.reset();
    await loadReleases(result.release.id);
    setNotice("Draft created. It is private until published.");
  } catch (error) {
    setNotice(error.message, true);
  }
});

elements.refreshButton.addEventListener("click", async () => {
  try {
    await loadReleases(state.release?.id);
    setNotice("Release list refreshed.");
  } catch (error) {
    setNotice(error.message, true);
  }
});

elements.saveButton.addEventListener("click", async () => {
  try {
    await saveContent();
  } catch (error) {
    setNotice(error.message, true);
  }
});

elements.saveVisualButton.addEventListener("click", async () => {
  try {
    await saveContent();
  } catch (error) {
    setNotice(error.message, true);
  }
});

elements.previewButton.addEventListener("click", () => {
  if (!state.release || state.release.status !== "draft") return;
  window.open(`/admin/preview/${encodeURIComponent(state.release.id)}`, "_blank", "noopener,noreferrer");
  setNotice("Draft preview opened in a new tab. Allow pop-ups if it does not appear.");
});

elements.publishButton.addEventListener("click", async () => {
  if (!state.release || state.release.status !== "draft") return;
  const confirmed = window.confirm("Publish this complete release to the public content endpoint?");
  if (!confirmed) return;
  try {
    await apiRequest(`/admin/releases/${encodeURIComponent(state.release.id)}/publish`, {
      method: "POST",
      body: JSON.stringify({})
    });
    await loadReleases(state.release.id);
    setNotice("Release published. The public website can now read this version.");
  } catch (error) {
    setNotice(error.message, true);
  }
});

elements.rollbackButton.addEventListener("click", async () => {
  const targetReleaseId = elements.rollbackSelect.value;
  if (!targetReleaseId) return;
  if (!window.confirm("Restore this archived version as the current publication?")) return;
  try {
    await apiRequest(`/admin/releases/rollback/${encodeURIComponent(targetReleaseId)}`, {
      method: "POST",
      body: JSON.stringify({ note: "Restored from the CMS dashboard." })
    });
    await loadReleases(targetReleaseId);
    setNotice("Archived release restored.");
  } catch (error) {
    setNotice(error.message, true);
  }
});

elements.refreshRevisionsButton.addEventListener("click", async () => {
  try {
    await loadRevisions();
    setNotice("Draft revision history refreshed.");
  } catch (error) {
    setNotice(error.message, true);
  }
});

elements.restoreRevisionButton.addEventListener("click", async () => {
  const revisionId = elements.revisionSelect.value;
  if (!revisionId || !state.release) return;
  if (!window.confirm("Restore the selected saved snapshot over the current draft?")) return;
  try {
    await apiRequest(
      `/admin/releases/${encodeURIComponent(state.release.id)}/revisions/${encodeURIComponent(revisionId)}/restore`,
      { method: "POST", body: JSON.stringify({}) }
    );
    await loadRelease(state.release.id);
    setNotice("Draft restored from its saved revision.");
  } catch (error) {
    setNotice(error.message, true);
  }
});

elements.deleteDraftButton.addEventListener("click", async () => {
  if (!state.release || state.release.status !== "draft") return;
  if (!window.confirm("Delete this draft and all of its draft content? This cannot be undone.")) return;
  try {
    await apiRequest(`/admin/releases/${encodeURIComponent(state.release.id)}`, { method: "DELETE" });
    await loadReleases();
    setNotice("Draft deleted.");
  } catch (error) {
    setNotice(error.message, true);
  }
});

for (const tab of elements.tabs) {
  tab.addEventListener("click", () => {
    for (const otherTab of elements.tabs) otherTab.classList.toggle("is-active", otherTab === tab);
    for (const panel of elements.panels) panel.hidden = panel.id !== tab.dataset.panel;
  });
}

const initialize = async () => {
  try {
    const result = await apiRequest("/auth/session");
    state.csrfToken = result.csrfToken;
    state.admin = result.admin;
    showAuthenticatedWorkspace();
    await loadReleases();
  } catch (error) {
    showLogin();
    if (error.status !== 401) setNotice(error.message, true);
  }
};

initialize();
