const REQUIRED_COLLECTIONS = [
  "profile",
  "homepage",
  "resume",
  "sections",
  "projects",
  "projectCategories",
  "projectCategoryAssignments",
  "technologies",
  "projectTechnologies",
  "projectContentItems",
  "featuredProjects",
  "skillCategories",
  "skills",
  "education",
  "experience",
  "certifications",
  "learningMilestones",
  "socialLinks",
  "theme",
  "background"
];

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VISUAL_KEY_PATTERN = /^[a-z0-9-]{1,60}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const PROFILE_FIELDS = [
  { key: "full_name", label: "Full Name", maxLength: 160, required: true, placeholder: "Your full name" },
  { key: "professional_title", label: "Professional Title", maxLength: 200, placeholder: "e.g. Full-Stack Developer" },
  { key: "email", label: "Public Email", type: "email", maxLength: 254, nullable: true, placeholder: "you@example.com" },
  { key: "phone", label: "Phone", maxLength: 50, nullable: true, placeholder: "+1 555 000 0000" },
  { key: "location", label: "Location", maxLength: 160, placeholder: "City, Country" },
  { key: "resume_url", label: "Resume URL (HTTPS)", type: "url", maxLength: 2048, nullable: true, placeholder: "https://example.com/resume.pdf" },
  { key: "biography", label: "Biography", multiline: true, rows: 4, maxLength: 20000, fullWidth: true },
  { key: "about_interest", label: "Areas of Interest", multiline: true, rows: 3, maxLength: 10000, fullWidth: true },
  { key: "project_experience", label: "Project Experience", multiline: true, rows: 3, maxLength: 10000, fullWidth: true },
  { key: "learning_approach", label: "Learning Approach", multiline: true, rows: 3, maxLength: 10000, fullWidth: true }
];

const HOMEPAGE_FIELDS = [
  { key: "hero_eyebrow", label: "Hero Eyebrow", maxLength: 160, placeholder: "Short top label" },
  { key: "hero_title", label: "Hero Title", maxLength: 240, required: true, placeholder: "Main headline" },
  { key: "hero_subtitle", label: "Hero Subtitle", maxLength: 300, fullWidth: true },
  { key: "hero_intro", label: "Hero Introduction", multiline: true, rows: 3, maxLength: 12000, fullWidth: true },
  { key: "primary_cta_label", label: "Primary Button Label", maxLength: 100, placeholder: "View Projects" },
  { key: "secondary_cta_label", label: "Secondary Button Label", maxLength: 100, placeholder: "Contact Me" },
  { key: "trajectory_title", label: "Trajectory Section Title", maxLength: 240, fullWidth: true },
  { key: "trajectory_intro", label: "Trajectory Section Intro", multiline: true, rows: 3, maxLength: 12000, fullWidth: true },
  { key: "projects_title", label: "Projects Section Title", maxLength: 240, fullWidth: true },
  { key: "projects_intro", label: "Projects Section Intro", multiline: true, rows: 3, maxLength: 12000, fullWidth: true }
];

const PROJECT_SCALAR_LABELS = {
  title: "Title",
  slug: "URL Slug",
  category_label: "Category Label",
  status_label: "Status",
  description: "Description",
  problem_statement: "Problem Statement",
  context: "Context",
  github_url: "GitHub URL",
  demo_url: "Demo URL",
  visual_key: "Visual Key",
  is_featured: "Featured on Homepage",
  show_in_resume: "Show in Resume"
};

const SKILL_FIELD_LABELS = {
  name: "Name",
  category_id: "Category",
  status_label: "Status",
  icon_text: "Icon Text",
  description: "Description",
  is_visible: "Visible"
};

const EDUCATION_FIELD_LABELS = {
  institution: "Institution",
  degree: "Degree",
  field_of_study: "Field of Study",
  location: "Location",
  start_date: "Start Date",
  end_date: "End Date",
  graduation_label: "Graduation Label",
  grade_label: "Grade Label",
  is_current: "Current",
  description: "Description"
};

const MILESTONE_FIELD_LABELS = {
  title: "Title",
  label: "Label",
  achieved_at: "Achieved Date",
  description: "Description"
};

const SOCIAL_FIELD_LABELS = {
  label: "Platform",
  url: "URL",
  accessible_label: "Accessible Label"
};

const OTHER_COLLECTION_LABELS = {
  sections: "Navigation Sections",
  projectCategories: "Project Categories",
  skillCategories: "Skill Categories",
  experience: "Experience Entries",
  certifications: "Certifications",
  theme: "Theme Settings",
  background: "Background Settings"
};

const state = {
  csrfToken: null,
  admin: null,
  releases: [],
  activeRelease: null,
  baselineContent: null,
  workingContent: null,
  activeSection: "profile",
  isPublishing: false
};

const elements = {
  loginPanel: document.querySelector("#login-panel"),
  loginForm: document.querySelector("#login-form"),
  emailInput: document.querySelector("#email"),
  passwordInput: document.querySelector("#password"),
  workspace: document.querySelector("#workspace"),
  logoutButton: document.querySelector("#logout-button"),
  welcomeTitle: document.querySelector("#welcome-title"),
  liveStatusChip: document.querySelector("#live-status-chip"),
  notice: document.querySelector("#notice"),
  changeCountBadge: document.querySelector("#change-count-badge"),
  toggleDiffBtn: document.querySelector("#toggle-diff-btn"),
  discardChangesBtn: document.querySelector("#discard-changes-btn"),
  historyDrawerBtn: document.querySelector("#history-drawer-btn"),
  updateLiveBtn: document.querySelector("#update-live-btn"),
  diffSummaryPanel: document.querySelector("#diff-summary-panel"),
  diffSummaryList: document.querySelector("#diff-summary-list"),
  sectionNavButtons: [...document.querySelectorAll(".section-nav-btn")],
  sectionPanels: {
    profile: document.querySelector("#section-profile"),
    homepage: document.querySelector("#section-homepage"),
    projects: document.querySelector("#section-projects"),
    skills: document.querySelector("#section-skills"),
    education: document.querySelector("#section-education"),
    social: document.querySelector("#section-social"),
    advanced: document.querySelector("#section-advanced")
  },
  profileFormFields: document.querySelector("#profile-form-fields"),
  homepageFormFields: document.querySelector("#homepage-form-fields"),
  projectsList: document.querySelector("#projects-list"),
  addProjectBtn: document.querySelector("#add-project-btn"),
  skillsList: document.querySelector("#skills-list"),
  addSkillBtn: document.querySelector("#add-skill-btn"),
  educationList: document.querySelector("#education-list"),
  addEducationBtn: document.querySelector("#add-education-btn"),
  milestonesList: document.querySelector("#milestones-list"),
  addMilestoneBtn: document.querySelector("#add-milestone-btn"),
  socialList: document.querySelector("#social-list"),
  addSocialBtn: document.querySelector("#add-social-btn"),
  resumeFormFields: document.querySelector("#resume-form-fields"),
  contentJson: document.querySelector("#content-json"),
  applyJsonBtn: document.querySelector("#apply-json-btn"),
  historyDrawer: document.querySelector("#history-drawer"),
  closeHistoryBtn: document.querySelector("#close-history-btn"),
  historyReleasesList: document.querySelector("#history-releases-list")
};

const deepClone = (value) => {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
};

const generateUuid = () => {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

const slugify = (value) => {
  const cleaned = String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
  return cleaned || "project";
};

const uniqueSlug = (base, existingSlugs) => {
  const root = slugify(base);
  if (!existingSlugs.has(root)) return root;
  let counter = 2;
  while (existingSlugs.has(`${root.slice(0, 90)}-${counter}`)) {
    counter += 1;
  }
  return `${root.slice(0, 90)}-${counter}`;
};

const normalizeTechName = (name) => String(name || "").normalize("NFKC").trim().toLowerCase();

const isValidHttpsUrl = (value) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && Boolean(parsed.hostname) && !parsed.username && !parsed.password && !/\s/.test(value);
  } catch {
    return false;
  }
};

const generateReleaseLabel = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return `Update ${date} ${time}`;
};

const formatDateLabel = (isoString) => {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
};

const truncateText = (text, max = 90) => {
  const str = String(text);
  return str.length > max ? `${str.slice(0, max - 1)}…` : str;
};

const formatDisplayValue = (value) => {
  if (value === null || value === undefined || value === "") return "(empty)";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return truncateText(String(value).replace(/\s+/g, " ").trim());
};

const canEdit = () => Boolean(
  state.admin?.roles?.some((role) => ["owner", "administrator", "editor"].includes(role))
);

const canPublish = () => Boolean(
  state.admin?.roles?.some((role) => ["owner", "administrator", "publisher"].includes(role))
);

const setNotice = (message, isError = false, isSuccess = false) => {
  if (!elements.notice) return;
  elements.notice.textContent = message;
  elements.notice.classList.toggle("is-error", Boolean(isError));
  elements.notice.classList.toggle("is-success", Boolean(isSuccess) && !isError);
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
    error.code = body?.error?.code;
    throw error;
  }
  return body;
};

// --- Relational Project Helpers ---

const getProjectTechString = (content, projectId) => {
  if (!content) return "";
  const techMap = new Map((content.technologies || []).map((t) => [t.id, t.name]));
  return (content.projectTechnologies || [])
    .filter((pt) => pt.project_id === projectId)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((pt) => techMap.get(pt.technology_id))
    .filter(Boolean)
    .join(", ");
};

const syncProjectTechnologies = (content, projectId, csvText) => {
  const rawNames = String(csvText || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  const uniqueNames = [];
  const seenNormalized = new Set();
  for (const name of rawNames) {
    const clipped = name.slice(0, 100);
    const norm = normalizeTechName(clipped);
    if (!norm || seenNormalized.has(norm)) continue;
    seenNormalized.add(norm);
    uniqueNames.push(clipped);
  }

  const byNormalized = new Map(
    (content.technologies || []).map((tech) => [normalizeTechName(tech.name), tech])
  );

  const otherProjectTechs = (content.projectTechnologies || []).filter(
    (pt) => pt.project_id !== projectId
  );

  const nextProjectTechs = [];
  uniqueNames.forEach((name, idx) => {
    const norm = normalizeTechName(name);
    let tech = byNormalized.get(norm);
    if (!tech) {
      tech = { id: generateUuid(), name };
      content.technologies.push(tech);
      byNormalized.set(norm, tech);
    }
    nextProjectTechs.push({
      project_id: projectId,
      technology_id: tech.id,
      sort_order: idx
    });
  });

  content.projectTechnologies = [...otherProjectTechs, ...nextProjectTechs];
};

const getProjectCategoryIds = (content, projectId) => {
  if (!content) return new Set();
  return new Set(
    (content.projectCategoryAssignments || [])
      .filter((row) => row.project_id === projectId)
      .map((row) => row.category_id)
  );
};

const getProjectCategoryNames = (content, projectId) => {
  if (!content) return "";
  const catMap = new Map((content.projectCategories || []).map((c) => [c.id, c.label]));
  return [...getProjectCategoryIds(content, projectId)]
    .map((id) => catMap.get(id))
    .filter(Boolean)
    .sort()
    .join(", ");
};

const setProjectCategoryAssigned = (content, projectId, categoryId, assigned) => {
  const filtered = (content.projectCategoryAssignments || []).filter(
    (row) => !(row.project_id === projectId && row.category_id === categoryId)
  );
  if (assigned) {
    filtered.push({ project_id: projectId, category_id: categoryId });
  }
  content.projectCategoryAssignments = filtered;
};

const getProjectContentLines = (content, projectId, itemType) => {
  if (!content) return "";
  return (content.projectContentItems || [])
    .filter((item) => item.project_id === projectId && item.item_type === itemType)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((item) => item.content)
    .join("\n");
};

const syncProjectContentItems = (content, projectId, itemType, text) => {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.slice(0, 4000));

  const others = (content.projectContentItems || []).filter(
    (item) => !(item.project_id === projectId && item.item_type === itemType)
  );

  const nextItems = lines.map((line, idx) => ({
    project_id: projectId,
    item_type: itemType,
    sort_order: idx,
    content: line
  }));

  content.projectContentItems = [...others, ...nextItems];
};

const syncFeaturedProjects = (content) => {
  const existingOrder = new Map(
    (content.featuredProjects || []).map((row, index) => [row.project_id, row.sort_order ?? index])
  );
  const featured = (content.projects || [])
    .filter((project) => Boolean(project.is_featured))
    .sort((a, b) => {
      const orderA = existingOrder.has(a.id) ? existingOrder.get(a.id) : 100000 + (a.sort_order ?? 0);
      const orderB = existingOrder.has(b.id) ? existingOrder.get(b.id) : 100000 + (b.sort_order ?? 0);
      return orderA - orderB;
    });

  content.featuredProjects = featured.map((project, idx) => ({
    project_id: project.id,
    sort_order: idx
  }));
};

const deleteProjectCascade = (content, projectId) => {
  content.projects = (content.projects || [])
    .filter((project) => project.id !== projectId)
    .map((project, idx) => ({ ...project, sort_order: idx }));
  content.projectTechnologies = (content.projectTechnologies || []).filter(
    (row) => row.project_id !== projectId
  );
  content.projectCategoryAssignments = (content.projectCategoryAssignments || []).filter(
    (row) => row.project_id !== projectId
  );
  content.projectContentItems = (content.projectContentItems || []).filter(
    (row) => row.project_id !== projectId
  );
  syncFeaturedProjects(content);
};

// --- Default Object Factories ---

const createEmptyProfile = () => ({
  full_name: "",
  professional_title: "",
  email: null,
  phone: null,
  location: "",
  biography: "",
  about_interest: "",
  project_experience: "",
  learning_approach: "",
  resume_url: null
});

const createEmptyHomepage = () => ({
  hero_eyebrow: "",
  hero_title: "",
  hero_subtitle: "",
  hero_intro: "",
  primary_cta_label: "",
  secondary_cta_label: "",
  trajectory_title: "",
  trajectory_intro: "",
  projects_title: "",
  projects_intro: ""
});

const createEmptyResume = () => ({
  summary: "",
  show_contact: true
});

// --- Safe DOM Builder Helpers ---

const createEl = (tag, props = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null) continue;
    if (key === "className") {
      node.className = value;
    } else if (key === "textContent") {
      node.textContent = value;
    } else if (key === "dataset") {
      for (const [dataKey, dataVal] of Object.entries(value)) {
        node.dataset[dataKey] = String(dataVal);
      }
    } else if (key in node) {
      node[key] = value;
    } else {
      node.setAttribute(key, String(value));
    }
  }
  for (const child of children) {
    if (child !== undefined && child !== null) node.append(child);
  }
  return node;
};

const normalizeFieldCompare = (val, nullable) => {
  if (nullable) {
    if (val === null || val === undefined || val === "") return null;
    return String(val);
  }
  return val === null || val === undefined ? "" : String(val);
};

const createTextField = ({
  id,
  label,
  value,
  baselineValue,
  type = "text",
  multiline = false,
  rows = 3,
  placeholder = "",
  maxLength,
  nullable = false,
  required = false,
  fullWidth = false,
  onChange
}) => {
  const wrapper = createEl("div", {
    className: `field-card${fullWidth || multiline ? " field-full" : ""}`
  });
  const labelEl = createEl("label", { htmlFor: id, textContent: required ? `${label} *` : label });
  const input = multiline
    ? createEl("textarea", { id, rows, placeholder })
    : createEl("input", { id, type, placeholder });

  if (maxLength) input.maxLength = maxLength;
  if (required) input.required = true;
  input.value = value ?? "";
  input.disabled = !canEdit();

  const updateHighlight = (currentNormalized) => {
    const baseNormalized = normalizeFieldCompare(baselineValue, nullable);
    const changed = currentNormalized !== baseNormalized;
    input.classList.toggle("field-changed", changed);
    wrapper.classList.toggle("field-changed", changed);
  };

  updateHighlight(normalizeFieldCompare(value, nullable));

  input.addEventListener("input", () => {
    let nextValue = input.value;
    if (nullable) {
      const trimmed = nextValue.trim();
      nextValue = trimmed === "" ? null : (type === "url" || type === "email" || type === "date" ? trimmed : nextValue);
    }
    updateHighlight(normalizeFieldCompare(nextValue, nullable));
    onChange(nextValue);
  });

  wrapper.append(labelEl, input);
  return wrapper;
};

const createCheckboxField = ({ id, label, checked, baselineChecked, onChange }) => {
  const wrapper = createEl("label", { className: "checkbox-label", htmlFor: id });
  const input = createEl("input", { id, type: "checkbox" });
  input.checked = Boolean(checked);
  input.disabled = !canEdit();
  const textSpan = createEl("span", { textContent: label });

  const updateHighlight = (isChecked) => {
    const changed = Boolean(isChecked) !== Boolean(baselineChecked);
    input.classList.toggle("field-changed", changed);
    wrapper.classList.toggle("field-changed", changed);
  };

  updateHighlight(input.checked);

  input.addEventListener("change", () => {
    updateHighlight(input.checked);
    onChange(input.checked);
  });

  wrapper.append(input, textSpan);
  return wrapper;
};

const createSelectField = ({ id, label, value, baselineValue, options, onChange }) => {
  const wrapper = createEl("div", { className: "field-card" });
  const labelEl = createEl("label", { htmlFor: id, textContent: label });
  const select = createEl("select", { id });
  select.disabled = !canEdit();

  for (const opt of options) {
    const optionEl = createEl("option", { value: opt.value, textContent: opt.label });
    select.append(optionEl);
  }
  select.value = value ?? "";

  const updateHighlight = (currentVal) => {
    const changed = String(currentVal ?? "") !== String(baselineValue ?? "");
    select.classList.toggle("field-changed", changed);
    wrapper.classList.toggle("field-changed", changed);
  };

  updateHighlight(select.value);

  select.addEventListener("change", () => {
    updateHighlight(select.value);
    onChange(select.value);
  });

  wrapper.append(labelEl, select);
  return wrapper;
};

// --- Diff Engine ---

const computeChanges = (baseline, working) => {
  if (!baseline || !working) return [];
  const changes = [];

  const pushChange = (section, label, before, after) => {
    changes.push({
      section,
      label,
      before: formatDisplayValue(before),
      after: formatDisplayValue(after)
    });
  };

  // 1. Profile
  const baseProfile = baseline.profile || createEmptyProfile();
  const workProfile = working.profile || createEmptyProfile();
  for (const field of PROFILE_FIELDS) {
    const before = normalizeFieldCompare(baseProfile[field.key], field.nullable);
    const after = normalizeFieldCompare(workProfile[field.key], field.nullable);
    if (before !== after) {
      pushChange("Profile & About", field.label, before, after);
    }
  }

  // 2. Homepage
  const baseHome = baseline.homepage || createEmptyHomepage();
  const workHome = working.homepage || createEmptyHomepage();
  for (const field of HOMEPAGE_FIELDS) {
    const before = normalizeFieldCompare(baseHome[field.key], false);
    const after = normalizeFieldCompare(workHome[field.key], false);
    if (before !== after) {
      pushChange("Homepage Hero", field.label, before, after);
    }
  }

  // 3. Resume
  const baseResume = baseline.resume || createEmptyResume();
  const workResume = working.resume || createEmptyResume();
  if (normalizeFieldCompare(baseResume.summary, false) !== normalizeFieldCompare(workResume.summary, false)) {
    pushChange("Resume", "Summary", baseResume.summary, workResume.summary);
  }
  if (Boolean(baseResume.show_contact) !== Boolean(workResume.show_contact)) {
    pushChange("Resume", "Show Contact Details", Boolean(baseResume.show_contact), Boolean(workResume.show_contact));
  }

  // 4. Projects + Relational Data
  const baseProjectsById = new Map((baseline.projects || []).map((p) => [p.id, p]));
  const workProjectsById = new Map((working.projects || []).map((p) => [p.id, p]));

  for (const project of working.projects || []) {
    const baseProject = baseProjectsById.get(project.id);
    const projectName = project.title || project.slug || "Untitled project";
    if (!baseProject) {
      pushChange("Projects", `Added project`, "(none)", projectName);
      continue;
    }
    for (const [key, fieldLabel] of Object.entries(PROJECT_SCALAR_LABELS)) {
      const nullable = key === "github_url" || key === "demo_url";
      const before = typeof baseProject[key] === "boolean"
        ? Boolean(baseProject[key])
        : normalizeFieldCompare(baseProject[key], nullable);
      const after = typeof project[key] === "boolean"
        ? Boolean(project[key])
        : normalizeFieldCompare(project[key], nullable);
      if (before !== after) {
        pushChange("Projects", `${projectName} · ${fieldLabel}`, before, after);
      }
    }

    const baseTechs = getProjectTechString(baseline, project.id);
    const workTechs = getProjectTechString(working, project.id);
    if (baseTechs !== workTechs) {
      pushChange("Projects", `${projectName} · Technologies`, baseTechs, workTechs);
    }

    const baseCats = getProjectCategoryNames(baseline, project.id);
    const workCats = getProjectCategoryNames(working, project.id);
    if (baseCats !== workCats) {
      pushChange("Projects", `${projectName} · Categories`, baseCats, workCats);
    }

    const baseFeatures = getProjectContentLines(baseline, project.id, "feature");
    const workFeatures = getProjectContentLines(working, project.id, "feature");
    if (baseFeatures !== workFeatures) {
      pushChange("Projects", `${projectName} · Key Features`, baseFeatures, workFeatures);
    }

    const baseContribs = getProjectContentLines(baseline, project.id, "contribution");
    const workContribs = getProjectContentLines(working, project.id, "contribution");
    if (baseContribs !== workContribs) {
      pushChange("Projects", `${projectName} · Contributions`, baseContribs, workContribs);
    }
  }

  for (const baseProject of baseline.projects || []) {
    if (!workProjectsById.has(baseProject.id)) {
      pushChange("Projects", "Removed project", baseProject.title || baseProject.slug, "(removed)");
    }
  }

  // 5. Skills
  const skillCatNames = new Map(
    [...(baseline.skillCategories || []), ...(working.skillCategories || [])].map((c) => [c.id, c.name])
  );
  const baseSkillsById = new Map((baseline.skills || []).map((s) => [s.id, s]));
  const workSkillsById = new Map((working.skills || []).map((s) => [s.id, s]));

  for (const skill of working.skills || []) {
    const baseSkill = baseSkillsById.get(skill.id);
    const skillName = skill.name || "Untitled skill";
    if (!baseSkill) {
      pushChange("Skills", "Added skill", "(none)", skillName);
      continue;
    }
    for (const [key, fieldLabel] of Object.entries(SKILL_FIELD_LABELS)) {
      const before = key === "is_visible" ? Boolean(baseSkill[key]) : normalizeFieldCompare(baseSkill[key], false);
      const after = key === "is_visible" ? Boolean(skill[key]) : normalizeFieldCompare(skill[key], false);
      if (before !== after) {
        const displayBefore = key === "category_id" ? (skillCatNames.get(before) || before) : before;
        const displayAfter = key === "category_id" ? (skillCatNames.get(after) || after) : after;
        pushChange("Skills", `${skillName} · ${fieldLabel}`, displayBefore, displayAfter);
      }
    }
  }

  for (const baseSkill of baseline.skills || []) {
    if (!workSkillsById.has(baseSkill.id)) {
      pushChange("Skills", "Removed skill", baseSkill.name, "(removed)");
    }
  }

  // 6. Education
  const baseEduById = new Map((baseline.education || []).map((e) => [e.id, e]));
  const workEduById = new Map((working.education || []).map((e) => [e.id, e]));

  for (const edu of working.education || []) {
    const baseEdu = baseEduById.get(edu.id);
    const eduName = edu.institution || "Untitled education";
    if (!baseEdu) {
      pushChange("Education", "Added education", "(none)", eduName);
      continue;
    }
    for (const [key, fieldLabel] of Object.entries(EDUCATION_FIELD_LABELS)) {
      const nullable = key === "start_date" || key === "end_date";
      const before = key === "is_current" ? Boolean(baseEdu[key]) : normalizeFieldCompare(baseEdu[key], nullable);
      const after = key === "is_current" ? Boolean(edu[key]) : normalizeFieldCompare(edu[key], nullable);
      if (before !== after) {
        pushChange("Education", `${eduName} · ${fieldLabel}`, before, after);
      }
    }
  }

  for (const baseEdu of baseline.education || []) {
    if (!workEduById.has(baseEdu.id)) {
      pushChange("Education", "Removed education", baseEdu.institution, "(removed)");
    }
  }

  // 7. Learning Milestones
  const baseMilestonesById = new Map((baseline.learningMilestones || []).map((m) => [m.id, m]));
  const workMilestonesById = new Map((working.learningMilestones || []).map((m) => [m.id, m]));

  for (const milestone of working.learningMilestones || []) {
    const baseMilestone = baseMilestonesById.get(milestone.id);
    const milestoneName = milestone.title || "Untitled milestone";
    if (!baseMilestone) {
      pushChange("Milestones", "Added milestone", "(none)", milestoneName);
      continue;
    }
    for (const [key, fieldLabel] of Object.entries(MILESTONE_FIELD_LABELS)) {
      const nullable = key === "achieved_at";
      const before = normalizeFieldCompare(baseMilestone[key], nullable);
      const after = normalizeFieldCompare(milestone[key], nullable);
      if (before !== after) {
        pushChange("Milestones", `${milestoneName} · ${fieldLabel}`, before, after);
      }
    }
  }

  for (const baseMilestone of baseline.learningMilestones || []) {
    if (!workMilestonesById.has(baseMilestone.id)) {
      pushChange("Milestones", "Removed milestone", baseMilestone.title, "(removed)");
    }
  }

  // 8. Social Links
  const baseSocialById = new Map((baseline.socialLinks || []).map((s) => [s.id, s]));
  const workSocialById = new Map((working.socialLinks || []).map((s) => [s.id, s]));

  for (const link of working.socialLinks || []) {
    const baseLink = baseSocialById.get(link.id);
    const linkName = link.label || "Untitled link";
    if (!baseLink) {
      pushChange("Social Links", "Added link", "(none)", `${linkName} (${link.url || ""})`);
      continue;
    }
    for (const [key, fieldLabel] of Object.entries(SOCIAL_FIELD_LABELS)) {
      const before = normalizeFieldCompare(baseLink[key], false);
      const after = normalizeFieldCompare(link[key], false);
      if (before !== after) {
        pushChange("Social Links", `${linkName} · ${fieldLabel}`, before, after);
      }
    }
  }

  for (const baseLink of baseline.socialLinks || []) {
    if (!workSocialById.has(baseLink.id)) {
      pushChange("Social Links", "Removed link", baseLink.label, "(removed)");
    }
  }

  // 9. Other collections (edited via Advanced JSON)
  for (const [key, label] of Object.entries(OTHER_COLLECTION_LABELS)) {
    if (JSON.stringify(baseline[key]) !== JSON.stringify(working[key])) {
      pushChange("Advanced", label, "Original", "Modified via JSON");
    }
  }

  return changes;
};

const syncJsonEditor = () => {
  if (!elements.contentJson || !state.workingContent) return;
  elements.contentJson.value = JSON.stringify(state.workingContent, null, 2);
};

const updateDiffUI = () => {
  const changes = computeChanges(state.baselineContent, state.workingContent);
  const count = changes.length;
  const hasPublished = state.releases.some((r) => r.status === "published");
  const canUpdateLive = canEdit() && canPublish();

  if (elements.changeCountBadge) {
    elements.changeCountBadge.textContent = count === 1 ? "1 unsaved change" : `${count} unsaved changes`;
    elements.changeCountBadge.classList.toggle("has-changes", count > 0);
  }

  if (elements.discardChangesBtn) {
    elements.discardChangesBtn.disabled = count === 0 || state.isPublishing;
  }

  if (elements.updateLiveBtn) {
    elements.updateLiveBtn.disabled = state.isPublishing || !canUpdateLive || (count === 0 && hasPublished);
  }

  if (elements.diffSummaryList) {
    elements.diffSummaryList.replaceChildren();
    if (count === 0) {
      elements.diffSummaryList.append(
        createEl("p", { className: "empty-state", textContent: "No unsaved changes. Everything matches the live website." })
      );
    } else {
      for (const change of changes) {
        const row = createEl(
          "div",
          { className: "diff-row" },
          createEl("div", { className: "diff-label", textContent: `${change.section} — ${change.label}` }),
          createEl("span", { className: "diff-old", textContent: change.before }),
          createEl("span", { className: "diff-arrow", textContent: "→" }),
          createEl("span", { className: "diff-new", textContent: change.after })
        );
        elements.diffSummaryList.append(row);
      }
    }
  }
};

const onContentMutated = () => {
  syncJsonEditor();
  updateDiffUI();
};

// --- Section Renderers ---

const renderProfileSection = () => {
  if (!elements.profileFormFields || !state.workingContent) return;
  elements.profileFormFields.replaceChildren();

  if (!state.workingContent.profile) {
    state.workingContent.profile = createEmptyProfile();
  }
  const profile = state.workingContent.profile;
  const baseProfile = state.baselineContent?.profile || createEmptyProfile();

  for (const field of PROFILE_FIELDS) {
    elements.profileFormFields.append(
      createTextField({
        id: `profile-${field.key}`,
        label: field.label,
        value: profile[field.key],
        baselineValue: baseProfile[field.key],
        type: field.type || "text",
        multiline: Boolean(field.multiline),
        rows: field.rows || 3,
        placeholder: field.placeholder || "",
        maxLength: field.maxLength,
        nullable: Boolean(field.nullable),
        required: Boolean(field.required),
        fullWidth: Boolean(field.fullWidth),
        onChange: (nextVal) => {
          profile[field.key] = nextVal;
          onContentMutated();
        }
      })
    );
  }
};

const renderHomepageSection = () => {
  if (!elements.homepageFormFields || !state.workingContent) return;
  elements.homepageFormFields.replaceChildren();

  if (!state.workingContent.homepage) {
    state.workingContent.homepage = createEmptyHomepage();
  }
  const homepage = state.workingContent.homepage;
  const baseHomepage = state.baselineContent?.homepage || createEmptyHomepage();

  for (const field of HOMEPAGE_FIELDS) {
    elements.homepageFormFields.append(
      createTextField({
        id: `homepage-${field.key}`,
        label: field.label,
        value: homepage[field.key],
        baselineValue: baseHomepage[field.key],
        type: "text",
        multiline: Boolean(field.multiline),
        rows: field.rows || 3,
        placeholder: field.placeholder || "",
        maxLength: field.maxLength,
        nullable: false,
        required: Boolean(field.required),
        fullWidth: Boolean(field.fullWidth),
        onChange: (nextVal) => {
          homepage[field.key] = nextVal;
          onContentMutated();
        }
      })
    );
  }
};

const renderProjectsSection = () => {
  if (!elements.projectsList || !state.workingContent) return;
  elements.projectsList.replaceChildren();

  const projects = state.workingContent.projects || [];
  const baseProjectsById = new Map((state.baselineContent?.projects || []).map((p) => [p.id, p]));
  const categories = state.workingContent.projectCategories || [];

  if (!projects.length) {
    elements.projectsList.append(
      createEl("p", { className: "empty-state", textContent: "No projects yet. Click Add Project to create your first one." })
    );
    return;
  }

  projects.forEach((project, idx) => {
    const baseProject = baseProjectsById.get(project.id);
    const isNew = !baseProject;

    const card = createEl("article", {
      className: `item-card${isNew ? " field-changed" : ""}`
    });

    const titleHeading = createEl("h4", {
      className: "item-card-title",
      textContent: project.title || `Project #${idx + 1}`
    });

    const deleteBtn = createEl("button", {
      type: "button",
      className: "btn btn-danger btn-sm",
      textContent: "Delete",
      disabled: !canEdit()
    });
    deleteBtn.addEventListener("click", () => {
      if (!window.confirm(`Delete project "${project.title || "Untitled"}"?`)) return;
      deleteProjectCascade(state.workingContent, project.id);
      renderProjectsSection();
      onContentMutated();
    });

    const header = createEl(
      "div",
      { className: "item-card-header" },
      titleHeading,
      createEl("div", { className: "item-card-actions" }, deleteBtn)
    );

    const grid = createEl("div", { className: "item-card-body" });

    grid.append(
      createTextField({
        id: `proj-title-${project.id}`,
        label: "Project Title",
        value: project.title,
        baselineValue: baseProject?.title ?? "",
        maxLength: 240,
        required: true,
        onChange: (val) => {
          project.title = val;
          titleHeading.textContent = val || `Project #${idx + 1}`;
          onContentMutated();
        }
      }),
      createTextField({
        id: `proj-slug-${project.id}`,
        label: "URL Slug",
        value: project.slug,
        baselineValue: baseProject?.slug ?? "",
        maxLength: 100,
        required: true,
        placeholder: "my-project-slug",
        onChange: (val) => {
          project.slug = val.trim().toLowerCase();
          onContentMutated();
        }
      }),
      createTextField({
        id: `proj-category-label-${project.id}`,
        label: "Category Label",
        value: project.category_label,
        baselineValue: baseProject?.category_label ?? "",
        maxLength: 160,
        placeholder: "e.g. Web Application",
        onChange: (val) => {
          project.category_label = val;
          onContentMutated();
        }
      }),
      createTextField({
        id: `proj-status-${project.id}`,
        label: "Status Label",
        value: project.status_label,
        baselineValue: baseProject?.status_label ?? "",
        maxLength: 80,
        placeholder: "e.g. Completed, In Progress",
        onChange: (val) => {
          project.status_label = val;
          onContentMutated();
        }
      }),
      createTextField({
        id: `proj-visual-key-${project.id}`,
        label: "Visual Key",
        value: project.visual_key,
        baselineValue: baseProject?.visual_key ?? "",
        maxLength: 60,
        required: true,
        placeholder: "lowercase-letters-and-hyphens",
        onChange: (val) => {
          project.visual_key = val.trim().toLowerCase();
          onContentMutated();
        }
      }),
      createTextField({
        id: `proj-github-${project.id}`,
        label: "GitHub URL (HTTPS)",
        type: "url",
        value: project.github_url,
        baselineValue: baseProject?.github_url ?? null,
        maxLength: 2048,
        nullable: true,
        placeholder: "https://github.com/username/repo",
        onChange: (val) => {
          project.github_url = val;
          onContentMutated();
        }
      }),
      createTextField({
        id: `proj-demo-${project.id}`,
        label: "Live Demo URL (HTTPS)",
        type: "url",
        value: project.demo_url,
        baselineValue: baseProject?.demo_url ?? null,
        maxLength: 2048,
        nullable: true,
        placeholder: "https://demo.example.com",
        onChange: (val) => {
          project.demo_url = val;
          onContentMutated();
        }
      }),
      createTextField({
        id: `proj-techs-${project.id}`,
        label: "Technologies (comma-separated)",
        value: getProjectTechString(state.workingContent, project.id),
        baselineValue: isNew ? "" : getProjectTechString(state.baselineContent, project.id),
        placeholder: "React, Node.js, PostgreSQL",
        fullWidth: true,
        onChange: (val) => {
          syncProjectTechnologies(state.workingContent, project.id, val);
          onContentMutated();
        }
      }),
      createTextField({
        id: `proj-desc-${project.id}`,
        label: "Description",
        value: project.description,
        baselineValue: baseProject?.description ?? "",
        multiline: true,
        rows: 3,
        maxLength: 12000,
        fullWidth: true,
        onChange: (val) => {
          project.description = val;
          onContentMutated();
        }
      }),
      createTextField({
        id: `proj-problem-${project.id}`,
        label: "Problem Statement",
        value: project.problem_statement,
        baselineValue: baseProject?.problem_statement ?? "",
        multiline: true,
        rows: 2,
        maxLength: 12000,
        fullWidth: true,
        onChange: (val) => {
          project.problem_statement = val;
          onContentMutated();
        }
      }),
      createTextField({
        id: `proj-context-${project.id}`,
        label: "Context",
        value: project.context,
        baselineValue: baseProject?.context ?? "",
        multiline: true,
        rows: 2,
        maxLength: 12000,
        fullWidth: true,
        onChange: (val) => {
          project.context = val;
          onContentMutated();
        }
      }),
      createTextField({
        id: `proj-features-${project.id}`,
        label: "Key Features (one per line)",
        value: getProjectContentLines(state.workingContent, project.id, "feature"),
        baselineValue: isNew ? "" : getProjectContentLines(state.baselineContent, project.id, "feature"),
        multiline: true,
        rows: 3,
        fullWidth: true,
        onChange: (val) => {
          syncProjectContentItems(state.workingContent, project.id, "feature", val);
          onContentMutated();
        }
      }),
      createTextField({
        id: `proj-contrib-${project.id}`,
        label: "My Contributions (one per line)",
        value: getProjectContentLines(state.workingContent, project.id, "contribution"),
        baselineValue: isNew ? "" : getProjectContentLines(state.baselineContent, project.id, "contribution"),
        multiline: true,
        rows: 3,
        fullWidth: true,
        onChange: (val) => {
          syncProjectContentItems(state.workingContent, project.id, "contribution", val);
          onContentMutated();
        }
      })
    );

    if (categories.length > 0) {
      const catWrapper = createEl("div", { className: "field-card field-full" });
      catWrapper.append(createEl("span", { className: "field-label", textContent: "Filter Categories" }));
      const catGroup = createEl("div", { className: "checkbox-group" });
      const currentAssigned = getProjectCategoryIds(state.workingContent, project.id);
      const baselineAssigned = isNew ? new Set() : getProjectCategoryIds(state.baselineContent, project.id);

      for (const category of categories) {
        catGroup.append(
          createCheckboxField({
            id: `proj-cat-${project.id}-${category.id}`,
            label: category.label,
            checked: currentAssigned.has(category.id),
            baselineChecked: baselineAssigned.has(category.id),
            onChange: (checked) => {
              setProjectCategoryAssigned(state.workingContent, project.id, category.id, checked);
              onContentMutated();
            }
          })
        );
      }
      catWrapper.append(catGroup);
      grid.append(catWrapper);
    }

    const flagsWrapper = createEl("div", { className: "field-card field-full" });
    const flagsGroup = createEl(
      "div",
      { className: "checkbox-group" },
      createCheckboxField({
        id: `proj-featured-${project.id}`,
        label: "Featured on Homepage",
        checked: Boolean(project.is_featured),
        baselineChecked: Boolean(baseProject?.is_featured),
        onChange: (checked) => {
          project.is_featured = checked;
          syncFeaturedProjects(state.workingContent);
          onContentMutated();
        }
      }),
      createCheckboxField({
        id: `proj-resume-${project.id}`,
        label: "Show in Resume",
        checked: Boolean(project.show_in_resume),
        baselineChecked: Boolean(baseProject?.show_in_resume),
        onChange: (checked) => {
          project.show_in_resume = checked;
          onContentMutated();
        }
      })
    );
    flagsWrapper.append(flagsGroup);
    grid.append(flagsWrapper);

    card.append(header, grid);
    elements.projectsList.append(card);
  });
};

const renderSkillsSection = () => {
  if (!elements.skillsList || !state.workingContent) return;
  elements.skillsList.replaceChildren();

  const skills = state.workingContent.skills || [];
  const categories = state.workingContent.skillCategories || [];
  const baseSkillsById = new Map((state.baselineContent?.skills || []).map((s) => [s.id, s]));

  if (!skills.length) {
    elements.skillsList.append(
      createEl("p", { className: "empty-state", textContent: "No skills yet. Click Add Skill to add one." })
    );
    return;
  }

  const categoryOptions = categories.map((cat) => ({ value: cat.id, label: cat.name }));

  skills.forEach((skill, idx) => {
    const baseSkill = baseSkillsById.get(skill.id);
    const isNew = !baseSkill;

    const card = createEl("article", {
      className: `item-card${isNew ? " field-changed" : ""}`
    });

    const titleHeading = createEl("h4", {
      className: "item-card-title",
      textContent: skill.name || `Skill #${idx + 1}`
    });

    const deleteBtn = createEl("button", {
      type: "button",
      className: "btn btn-danger btn-sm",
      textContent: "Delete",
      disabled: !canEdit()
    });
    deleteBtn.addEventListener("click", () => {
      if (!window.confirm(`Delete skill "${skill.name || "Untitled"}"?`)) return;
      state.workingContent.skills = state.workingContent.skills
        .filter((s) => s.id !== skill.id)
        .map((s, order) => ({ ...s, sort_order: order }));
      renderSkillsSection();
      onContentMutated();
    });

    const header = createEl(
      "div",
      { className: "item-card-header" },
      titleHeading,
      createEl("div", { className: "item-card-actions" }, deleteBtn)
    );

    const grid = createEl("div", { className: "item-card-body" });
    grid.append(
      createTextField({
        id: `skill-name-${skill.id}`,
        label: "Skill Name",
        value: skill.name,
        baselineValue: baseSkill?.name ?? "",
        maxLength: 140,
        required: true,
        onChange: (val) => {
          skill.name = val;
          titleHeading.textContent = val || `Skill #${idx + 1}`;
          onContentMutated();
        }
      }),
      createSelectField({
        id: `skill-cat-${skill.id}`,
        label: "Category",
        value: skill.category_id,
        baselineValue: baseSkill?.category_id ?? "",
        options: categoryOptions,
        onChange: (val) => {
          skill.category_id = val;
          onContentMutated();
        }
      }),
      createTextField({
        id: `skill-status-${skill.id}`,
        label: "Status Label",
        value: skill.status_label,
        baselineValue: baseSkill?.status_label ?? "",
        maxLength: 80,
        placeholder: "e.g. Core, Proficient, Learning",
        onChange: (val) => {
          skill.status_label = val;
          onContentMutated();
        }
      }),
      createTextField({
        id: `skill-icon-${skill.id}`,
        label: "Icon Text",
        value: skill.icon_text,
        baselineValue: baseSkill?.icon_text ?? "",
        maxLength: 32,
        placeholder: "e.g. JS, PY, DB",
        onChange: (val) => {
          skill.icon_text = val;
          onContentMutated();
        }
      }),
      createTextField({
        id: `skill-desc-${skill.id}`,
        label: "Description",
        value: skill.description,
        baselineValue: baseSkill?.description ?? "",
        multiline: true,
        rows: 2,
        maxLength: 10000,
        fullWidth: true,
        onChange: (val) => {
          skill.description = val;
          onContentMutated();
        }
      }),
      createEl(
        "div",
        { className: "field-card field-full" },
        createCheckboxField({
          id: `skill-visible-${skill.id}`,
          label: "Visible on Website",
          checked: Boolean(skill.is_visible),
          baselineChecked: Boolean(baseSkill?.is_visible),
          onChange: (checked) => {
            skill.is_visible = checked;
            onContentMutated();
          }
        })
      )
    );

    card.append(header, grid);
    elements.skillsList.append(card);
  });
};

const renderEducationSection = () => {
  if (!state.workingContent) return;

  // Education entries
  if (elements.educationList) {
    elements.educationList.replaceChildren();
    const entries = state.workingContent.education || [];
    const baseEduById = new Map((state.baselineContent?.education || []).map((e) => [e.id, e]));

    if (!entries.length) {
      elements.educationList.append(
        createEl("p", { className: "empty-state", textContent: "No education entries yet." })
      );
    } else {
      entries.forEach((edu, idx) => {
        const baseEdu = baseEduById.get(edu.id);
        const isNew = !baseEdu;
        const card = createEl("article", {
          className: `item-card${isNew ? " field-changed" : ""}`
        });

        const titleHeading = createEl("h4", {
          className: "item-card-title",
          textContent: edu.institution || `Education #${idx + 1}`
        });

        const deleteBtn = createEl("button", {
          type: "button",
          className: "btn btn-danger btn-sm",
          textContent: "Delete",
          disabled: !canEdit()
        });
        deleteBtn.addEventListener("click", () => {
          if (!window.confirm(`Delete education entry "${edu.institution || "Untitled"}"?`)) return;
          state.workingContent.education = state.workingContent.education
            .filter((item) => item.id !== edu.id)
            .map((item, order) => ({ ...item, sort_order: order }));
          renderEducationSection();
          onContentMutated();
        });

        const header = createEl(
          "div",
          { className: "item-card-header" },
          titleHeading,
          createEl("div", { className: "item-card-actions" }, deleteBtn)
        );

        const grid = createEl("div", { className: "item-card-body" });
        grid.append(
          createTextField({
            id: `edu-inst-${edu.id}`,
            label: "Institution",
            value: edu.institution,
            baselineValue: baseEdu?.institution ?? "",
            maxLength: 200,
            required: true,
            onChange: (val) => {
              edu.institution = val;
              titleHeading.textContent = val || `Education #${idx + 1}`;
              onContentMutated();
            }
          }),
          createTextField({
            id: `edu-degree-${edu.id}`,
            label: "Degree",
            value: edu.degree,
            baselineValue: baseEdu?.degree ?? "",
            maxLength: 160,
            onChange: (val) => {
              edu.degree = val;
              onContentMutated();
            }
          }),
          createTextField({
            id: `edu-field-${edu.id}`,
            label: "Field of Study",
            value: edu.field_of_study,
            baselineValue: baseEdu?.field_of_study ?? "",
            maxLength: 160,
            onChange: (val) => {
              edu.field_of_study = val;
              onContentMutated();
            }
          }),
          createTextField({
            id: `edu-location-${edu.id}`,
            label: "Location",
            value: edu.location,
            baselineValue: baseEdu?.location ?? "",
            maxLength: 160,
            onChange: (val) => {
              edu.location = val;
              onContentMutated();
            }
          }),
          createTextField({
            id: `edu-start-${edu.id}`,
            label: "Start Date",
            type: "date",
            value: edu.start_date,
            baselineValue: baseEdu?.start_date ?? null,
            nullable: true,
            onChange: (val) => {
              edu.start_date = val;
              onContentMutated();
            }
          }),
          createTextField({
            id: `edu-end-${edu.id}`,
            label: "End Date",
            type: "date",
            value: edu.end_date,
            baselineValue: baseEdu?.end_date ?? null,
            nullable: true,
            onChange: (val) => {
              edu.end_date = val;
              onContentMutated();
            }
          }),
          createTextField({
            id: `edu-grad-${edu.id}`,
            label: "Graduation Label",
            value: edu.graduation_label,
            baselineValue: baseEdu?.graduation_label ?? "",
            maxLength: 100,
            placeholder: "e.g. Expected 2027",
            onChange: (val) => {
              edu.graduation_label = val;
              onContentMutated();
            }
          }),
          createTextField({
            id: `edu-grade-${edu.id}`,
            label: "Grade / GPA Label",
            value: edu.grade_label,
            baselineValue: baseEdu?.grade_label ?? "",
            maxLength: 80,
            onChange: (val) => {
              edu.grade_label = val;
              onContentMutated();
            }
          }),
          createTextField({
            id: `edu-desc-${edu.id}`,
            label: "Description",
            value: edu.description,
            baselineValue: baseEdu?.description ?? "",
            multiline: true,
            rows: 3,
            maxLength: 12000,
            fullWidth: true,
            onChange: (val) => {
              edu.description = val;
              onContentMutated();
            }
          }),
          createEl(
            "div",
            { className: "field-card field-full" },
            createCheckboxField({
              id: `edu-current-${edu.id}`,
              label: "Currently Studying Here",
              checked: Boolean(edu.is_current),
              baselineChecked: Boolean(baseEdu?.is_current),
              onChange: (checked) => {
                edu.is_current = checked;
                onContentMutated();
              }
            })
          )
        );

        card.append(header, grid);
        elements.educationList.append(card);
      });
    }
  }

  // Learning milestones
  if (elements.milestonesList) {
    elements.milestonesList.replaceChildren();
    const milestones = state.workingContent.learningMilestones || [];
    const baseMilestonesById = new Map((state.baselineContent?.learningMilestones || []).map((m) => [m.id, m]));

    if (!milestones.length) {
      elements.milestonesList.append(
        createEl("p", { className: "empty-state", textContent: "No learning milestones yet." })
      );
    } else {
      milestones.forEach((milestone, idx) => {
        const baseMilestone = baseMilestonesById.get(milestone.id);
        const isNew = !baseMilestone;
        const card = createEl("article", {
          className: `item-card${isNew ? " field-changed" : ""}`
        });

        const titleHeading = createEl("h4", {
          className: "item-card-title",
          textContent: milestone.title || `Milestone #${idx + 1}`
        });

        const deleteBtn = createEl("button", {
          type: "button",
          className: "btn btn-danger btn-sm",
          textContent: "Delete",
          disabled: !canEdit()
        });
        deleteBtn.addEventListener("click", () => {
          if (!window.confirm(`Delete milestone "${milestone.title || "Untitled"}"?`)) return;
          state.workingContent.learningMilestones = state.workingContent.learningMilestones
            .filter((item) => item.id !== milestone.id)
            .map((item, order) => ({ ...item, sort_order: order }));
          renderEducationSection();
          onContentMutated();
        });

        const header = createEl(
          "div",
          { className: "item-card-header" },
          titleHeading,
          createEl("div", { className: "item-card-actions" }, deleteBtn)
        );

        const grid = createEl("div", { className: "item-card-body" });
        grid.append(
          createTextField({
            id: `mile-title-${milestone.id}`,
            label: "Milestone Title",
            value: milestone.title,
            baselineValue: baseMilestone?.title ?? "",
            maxLength: 200,
            required: true,
            onChange: (val) => {
              milestone.title = val;
              titleHeading.textContent = val || `Milestone #${idx + 1}`;
              onContentMutated();
            }
          }),
          createTextField({
            id: `mile-label-${milestone.id}`,
            label: "Timeframe / Badge Label",
            value: milestone.label,
            baselineValue: baseMilestone?.label ?? "",
            maxLength: 120,
            placeholder: "e.g. 2025 · Phase 1",
            onChange: (val) => {
              milestone.label = val;
              onContentMutated();
            }
          }),
          createTextField({
            id: `mile-date-${milestone.id}`,
            label: "Achieved Date",
            type: "date",
            value: milestone.achieved_at,
            baselineValue: baseMilestone?.achieved_at ?? null,
            nullable: true,
            onChange: (val) => {
              milestone.achieved_at = val;
              onContentMutated();
            }
          }),
          createTextField({
            id: `mile-desc-${milestone.id}`,
            label: "Description",
            value: milestone.description,
            baselineValue: baseMilestone?.description ?? "",
            multiline: true,
            rows: 3,
            maxLength: 12000,
            fullWidth: true,
            onChange: (val) => {
              milestone.description = val;
              onContentMutated();
            }
          })
        );

        card.append(header, grid);
        elements.milestonesList.append(card);
      });
    }
  }
};

const renderSocialAndResumeSection = () => {
  if (!state.workingContent) return;

  // Social links
  if (elements.socialList) {
    elements.socialList.replaceChildren();
    const links = state.workingContent.socialLinks || [];
    const baseLinksById = new Map((state.baselineContent?.socialLinks || []).map((s) => [s.id, s]));

    if (!links.length) {
      elements.socialList.append(
        createEl("p", { className: "empty-state", textContent: "No social links yet." })
      );
    } else {
      links.forEach((link, idx) => {
        const baseLink = baseLinksById.get(link.id);
        const isNew = !baseLink;
        const card = createEl("article", {
          className: `item-card${isNew ? " field-changed" : ""}`
        });

        const titleHeading = createEl("h4", {
          className: "item-card-title",
          textContent: link.label || `Social Link #${idx + 1}`
        });

        const deleteBtn = createEl("button", {
          type: "button",
          className: "btn btn-danger btn-sm",
          textContent: "Delete",
          disabled: !canEdit()
        });
        deleteBtn.addEventListener("click", () => {
          if (!window.confirm(`Delete social link "${link.label || "Untitled"}"?`)) return;
          state.workingContent.socialLinks = state.workingContent.socialLinks
            .filter((item) => item.id !== link.id)
            .map((item, order) => ({ ...item, sort_order: order }));
          renderSocialAndResumeSection();
          onContentMutated();
        });

        const header = createEl(
          "div",
          { className: "item-card-header" },
          titleHeading,
          createEl("div", { className: "item-card-actions" }, deleteBtn)
        );

        const grid = createEl("div", { className: "item-card-body" });
        grid.append(
          createTextField({
            id: `social-label-${link.id}`,
            label: "Platform Label",
            value: link.label,
            baselineValue: baseLink?.label ?? "",
            maxLength: 80,
            required: true,
            placeholder: "e.g. GitHub, LinkedIn",
            onChange: (val) => {
              link.label = val;
              titleHeading.textContent = val || `Social Link #${idx + 1}`;
              onContentMutated();
            }
          }),
          createTextField({
            id: `social-url-${link.id}`,
            label: "URL (HTTPS)",
            type: "url",
            value: link.url,
            baselineValue: baseLink?.url ?? "",
            maxLength: 2048,
            required: true,
            placeholder: "https://github.com/username",
            onChange: (val) => {
              link.url = val.trim();
              onContentMutated();
            }
          }),
          createTextField({
            id: `social-aria-${link.id}`,
            label: "Accessible Label",
            value: link.accessible_label,
            baselineValue: baseLink?.accessible_label ?? "",
            maxLength: 160,
            placeholder: "e.g. Visit GitHub profile",
            fullWidth: true,
            onChange: (val) => {
              link.accessible_label = val;
              onContentMutated();
            }
          })
        );

        card.append(header, grid);
        elements.socialList.append(card);
      });
    }
  }

  // Resume settings
  if (elements.resumeFormFields) {
    elements.resumeFormFields.replaceChildren();
    if (!state.workingContent.resume) {
      state.workingContent.resume = createEmptyResume();
    }
    const resume = state.workingContent.resume;
    const baseResume = state.baselineContent?.resume || createEmptyResume();

    elements.resumeFormFields.append(
      createTextField({
        id: "resume-summary",
        label: "Resume Summary",
        value: resume.summary,
        baselineValue: baseResume.summary,
        multiline: true,
        rows: 4,
        maxLength: 12000,
        fullWidth: true,
        onChange: (val) => {
          resume.summary = val;
          onContentMutated();
        }
      }),
      createEl(
        "div",
        { className: "field-card field-full" },
        createCheckboxField({
          id: "resume-show-contact",
          label: "Show Contact Information on Resume",
          checked: Boolean(resume.show_contact),
          baselineChecked: Boolean(baseResume.show_contact),
          onChange: (checked) => {
            resume.show_contact = checked;
            onContentMutated();
          }
        })
      )
    );
  }
};

const renderAllSections = () => {
  renderProfileSection();
  renderHomepageSection();
  renderProjectsSection();
  renderSkillsSection();
  renderEducationSection();
  renderSocialAndResumeSection();
  syncJsonEditor();
  updateDiffUI();
};

const renderLiveStatusChip = () => {
  if (!elements.liveStatusChip) return;
  const published = state.releases.find((r) => r.status === "published");
  if (published) {
    const when = formatDateLabel(published.published_at || published.created_at);
    elements.liveStatusChip.textContent = when ? `Live · ${published.label} (${when})` : `Live · ${published.label}`;
  } else if (state.activeRelease) {
    elements.liveStatusChip.textContent = `Draft only · ${state.activeRelease.label}`;
  } else {
    elements.liveStatusChip.textContent = "No live version yet";
  }
};

const renderHistoryDrawer = () => {
  if (!elements.historyReleasesList) return;
  elements.historyReleasesList.replaceChildren();

  const historyItems = state.releases
    .filter((r) => r.status === "published" || r.status === "archived")
    .sort((a, b) => {
      if (a.status === "published" && b.status !== "published") return -1;
      if (b.status === "published" && a.status !== "published") return 1;
      const timeA = Date.parse(a.published_at || a.archived_at || a.created_at || 0);
      const timeB = Date.parse(b.published_at || b.archived_at || b.created_at || 0);
      return timeB - timeA;
    });

  if (!historyItems.length) {
    elements.historyReleasesList.append(
      createEl("p", { className: "empty-state", textContent: "No published versions yet." })
    );
    return;
  }

  for (const release of historyItems) {
    const isLive = release.status === "published";
    const metaText = isLive
      ? `Published ${formatDateLabel(release.published_at || release.created_at)}`
      : `Archived ${formatDateLabel(release.archived_at || release.published_at || release.created_at)}`;

    const topRow = createEl(
      "div",
      { className: "history-item-top" },
      createEl("span", { className: "history-item-label", textContent: release.label }),
      createEl("span", {
        className: `badge ${isLive ? "badge-live" : "badge-archived"}`,
        textContent: isLive ? "Live now" : "Archived"
      })
    );

    const item = createEl(
      "div",
      { className: "history-item" },
      topRow,
      createEl("div", { className: "history-item-meta", textContent: metaText })
    );

    if (!isLive) {
      const restoreBtn = createEl("button", {
        type: "button",
        className: "btn btn-ghost btn-sm",
        textContent: "Restore this version",
        disabled: !canPublish() || state.isPublishing
      });
      restoreBtn.addEventListener("click", () => handleRestoreVersion(release));
      item.append(restoreBtn);
    }

    elements.historyReleasesList.append(item);
  }
};

// --- Client-Side Preflight Validation ---

const validateWorkingContent = (content) => {
  if (!content || typeof content !== "object" || Array.isArray(content)) {
    return "Content document is missing or invalid.";
  }
  for (const key of REQUIRED_COLLECTIONS) {
    if (!(key in content)) {
      return `Content document is missing required collection "${key}".`;
    }
  }
  if (!content.profile || !String(content.profile.full_name || "").trim()) {
    return "Profile → Full Name is required before publishing.";
  }
  if (content.profile.email !== null && content.profile.email !== "" && !EMAIL_PATTERN.test(content.profile.email)) {
    return "Profile → Public Email must be a valid email address (or left blank).";
  }
  if (content.profile.resume_url !== null && content.profile.resume_url !== "" && !isValidHttpsUrl(content.profile.resume_url)) {
    return "Profile → Resume URL must be a valid HTTPS URL (or left blank).";
  }
  if (!content.homepage || !String(content.homepage.hero_title || "").trim()) {
    return "Homepage Hero → Hero Title is required before publishing.";
  }

  const seenSlugs = new Set();
  for (const project of content.projects || []) {
    if (!String(project.title || "").trim()) {
      return "Every project must have a Title.";
    }
    if (!SLUG_PATTERN.test(project.slug || "")) {
      return `Project "${project.title}" has an invalid URL Slug (use lowercase letters, numbers, and hyphens only).`;
    }
    if (seenSlugs.has(project.slug)) {
      return `Duplicate project URL Slug "${project.slug}". Each project must have a unique slug.`;
    }
    seenSlugs.add(project.slug);
    if (!VISUAL_KEY_PATTERN.test(project.visual_key || "")) {
      return `Project "${project.title}" has an invalid Visual Key (use lowercase letters, numbers, and hyphens only).`;
    }
    if (project.github_url !== null && project.github_url !== "" && !isValidHttpsUrl(project.github_url)) {
      return `Project "${project.title}" → GitHub URL must be a valid HTTPS URL (or left blank).`;
    }
    if (project.demo_url !== null && project.demo_url !== "" && !isValidHttpsUrl(project.demo_url)) {
      return `Project "${project.title}" → Live Demo URL must be a valid HTTPS URL (or left blank).`;
    }
  }

  const validSkillCatIds = new Set((content.skillCategories || []).map((c) => c.id));
  for (const skill of content.skills || []) {
    if (!String(skill.name || "").trim()) {
      return "Every skill must have a Name.";
    }
    if (!validSkillCatIds.has(skill.category_id)) {
      return `Skill "${skill.name}" must belong to a valid Skill Category.`;
    }
  }

  for (const edu of content.education || []) {
    if (!String(edu.institution || "").trim()) {
      return "Every education entry must have an Institution.";
    }
    if (edu.start_date !== null && edu.start_date !== "" && !DATE_PATTERN.test(edu.start_date)) {
      return `Education "${edu.institution}" → Start Date must be YYYY-MM-DD.`;
    }
    if (edu.end_date !== null && edu.end_date !== "" && !DATE_PATTERN.test(edu.end_date)) {
      return `Education "${edu.institution}" → End Date must be YYYY-MM-DD.`;
    }
  }

  for (const milestone of content.learningMilestones || []) {
    if (!String(milestone.title || "").trim()) {
      return "Every learning milestone must have a Title.";
    }
    if (milestone.achieved_at !== null && milestone.achieved_at !== "" && !DATE_PATTERN.test(milestone.achieved_at)) {
      return `Milestone "${milestone.title}" → Achieved Date must be YYYY-MM-DD.`;
    }
  }

  for (const link of content.socialLinks || []) {
    if (!String(link.label || "").trim()) {
      return "Every social link must have a Platform Label.";
    }
    if (!isValidHttpsUrl(link.url || "")) {
      return `Social link "${link.label}" must have a valid HTTPS URL.`;
    }
  }

  return null;
};

// --- Data Loading & Workflows ---

const loadInitialWorkspaceData = async () => {
  const result = await apiRequest("/admin/releases");
  state.releases = result.releases || [];

  let targetRelease = state.releases.find((r) => r.status === "published")
    || state.releases.find((r) => r.status === "draft")
    || null;
  let createdInitialDraft = false;

  if (!targetRelease && canEdit()) {
    const created = await apiRequest("/admin/releases", {
      method: "POST",
      body: JSON.stringify({ label: "Initial Release" })
    });
    targetRelease = created.release;
    const refreshed = await apiRequest("/admin/releases");
    state.releases = refreshed.releases || [targetRelease];
    createdInitialDraft = true;
  }

  state.activeRelease = targetRelease;
  renderLiveStatusChip();
  renderHistoryDrawer();

  if (!targetRelease) {
    state.baselineContent = null;
    state.workingContent = null;
    setNotice("No content release exists yet. An administrator must create the first release.", false);
    updateDiffUI();
    return;
  }

  const contentResult = await apiRequest(`/admin/releases/${encodeURIComponent(targetRelease.id)}/content`);
  state.activeRelease = contentResult.release;
  state.baselineContent = deepClone(contentResult.content);
  state.workingContent = deepClone(contentResult.content);

  renderAllSections();
  renderLiveStatusChip();

  if (createdInitialDraft) {
    setNotice("Initial draft created. Fill in your Profile and Homepage Hero, then click Update Live Website.");
  }
};

const handleUpdateLiveWebsite = async () => {
  if (state.isPublishing) return;
  if (!canEdit() || !canPublish()) {
    setNotice("Your account does not have permission to edit and publish live updates.", true);
    return;
  }

  if (!state.workingContent) {
    try {
      await loadInitialWorkspaceData();
    } catch (error) {
      setNotice(error.message || "Unable to initialize release content.", true);
      return;
    }
    if (!state.workingContent) {
      setNotice("No release content is loaded yet.", true);
      return;
    }
  }

  const validationError = validateWorkingContent(state.workingContent);
  if (validationError) {
    setNotice(validationError, true);
    return;
  }

  state.isPublishing = true;
  const originalLabel = elements.updateLiveBtn?.textContent || "Update Live Website";
  if (elements.updateLiveBtn) {
    elements.updateLiveBtn.disabled = true;
    elements.updateLiveBtn.textContent = "Updating live website…";
  }
  setNotice("Saving and publishing your changes…");

  try {
    // Step a: Refresh releases and reuse existing draft or create a new one
    const releasesResponse = await apiRequest("/admin/releases");
    state.releases = releasesResponse.releases || [];
    let draft = state.releases.find((r) => r.status === "draft");

    if (!draft) {
      const created = await apiRequest("/admin/releases", {
        method: "POST",
        body: JSON.stringify({ label: generateReleaseLabel() })
      });
      draft = created.release;
    }

    // Step b: Save workingContent to the draft
    await apiRequest(`/admin/releases/${encodeURIComponent(draft.id)}/content`, {
      method: "PUT",
      body: JSON.stringify({ content: state.workingContent })
    });

    // Step c: Atomically publish the draft
    await apiRequest(`/admin/releases/${encodeURIComponent(draft.id)}/publish`, {
      method: "POST",
      body: JSON.stringify({})
    });

    // Refresh state from the newly published release
    await loadInitialWorkspaceData();
    if (elements.diffSummaryPanel) elements.diffSummaryPanel.hidden = true;
    elements.toggleDiffBtn?.setAttribute("aria-expanded", "false");
    setNotice("Live website updated! Changes will appear within 60 seconds.", false, true);
  } catch (error) {
    setNotice(error.message || "Failed to update the live website.", true);
  } finally {
    state.isPublishing = false;
    if (elements.updateLiveBtn) {
      elements.updateLiveBtn.textContent = originalLabel;
    }
    updateDiffUI();
    renderHistoryDrawer();
  }
};

const handleRestoreVersion = async (release) => {
  if (!release || state.isPublishing) return;
  if (!canPublish()) {
    setNotice("Your account does not have permission to restore versions.", true);
    return;
  }
  const confirmed = window.confirm(
    `Restore "${release.label}" as the live website? Any unsaved edits in this editor will be replaced.`
  );
  if (!confirmed) return;

  state.isPublishing = true;
  renderHistoryDrawer();
  updateDiffUI();
  setNotice(`Restoring "${release.label}"…`);

  try {
    await apiRequest(`/admin/releases/rollback/${encodeURIComponent(release.id)}`, {
      method: "POST",
      body: JSON.stringify({ note: "Restored from Admin Portal history drawer." })
    });
    await loadInitialWorkspaceData();
    if (elements.historyDrawer) elements.historyDrawer.hidden = true;
    if (elements.diffSummaryPanel) elements.diffSummaryPanel.hidden = true;
    elements.toggleDiffBtn?.setAttribute("aria-expanded", "false");
    setNotice(`Restored "${release.label}"! Live website will reflect this version within 60 seconds.`, false, true);
  } catch (error) {
    setNotice(error.message || "Failed to restore that version.", true);
  } finally {
    state.isPublishing = false;
    renderHistoryDrawer();
    updateDiffUI();
  }
};

// --- Navigation & Shell State ---

const switchSection = (sectionKey) => {
  if (!elements.sectionPanels[sectionKey]) return;
  state.activeSection = sectionKey;

  for (const btn of elements.sectionNavButtons) {
    const isActive = btn.dataset.section === sectionKey;
    btn.classList.toggle("is-active", isActive);
    if (isActive) {
      btn.setAttribute("aria-current", "page");
    } else {
      btn.removeAttribute("aria-current");
    }
  }
  for (const [key, panel] of Object.entries(elements.sectionPanels)) {
    if (panel) panel.hidden = key !== sectionKey;
  }
};

const showAuthenticatedWorkspace = () => {
  if (elements.loginPanel) elements.loginPanel.hidden = true;
  if (elements.workspace) elements.workspace.hidden = false;
  if (elements.logoutButton) elements.logoutButton.hidden = false;
  if (elements.welcomeTitle) {
    elements.welcomeTitle.textContent = `Welcome, ${state.admin.displayName || state.admin.email}`;
  }
  const editable = canEdit();
  if (elements.addProjectBtn) elements.addProjectBtn.disabled = !editable;
  if (elements.addSkillBtn) elements.addSkillBtn.disabled = !editable;
  if (elements.addEducationBtn) elements.addEducationBtn.disabled = !editable;
  if (elements.addMilestoneBtn) elements.addMilestoneBtn.disabled = !editable;
  if (elements.addSocialBtn) elements.addSocialBtn.disabled = !editable;
  if (elements.applyJsonBtn) elements.applyJsonBtn.disabled = !editable;
  if (elements.contentJson) elements.contentJson.readOnly = !editable;
  switchSection(state.activeSection);
};

const showLogin = () => {
  state.csrfToken = null;
  state.admin = null;
  state.releases = [];
  state.activeRelease = null;
  state.baselineContent = null;
  state.workingContent = null;
  if (elements.loginPanel) elements.loginPanel.hidden = false;
  if (elements.workspace) elements.workspace.hidden = true;
  if (elements.logoutButton) elements.logoutButton.hidden = true;
  if (elements.historyDrawer) elements.historyDrawer.hidden = true;
  if (elements.diffSummaryPanel) elements.diffSummaryPanel.hidden = true;
};

// --- Event Listeners ---

elements.loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  setNotice("");
  try {
    const result = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: elements.emailInput?.value || "",
        password: elements.passwordInput?.value || ""
      })
    });
    state.csrfToken = result.csrfToken;
    state.admin = result.admin;
    elements.loginForm.reset();
    showAuthenticatedWorkspace();
    await loadInitialWorkspaceData();
    setNotice("Signed in. Edit any section below and click Update Live Website when ready.");
  } catch (error) {
    setNotice(error.message || "Sign in failed.", true);
  }
});

elements.logoutButton?.addEventListener("click", async () => {
  try {
    await apiRequest("/auth/logout", { method: "POST" });
    showLogin();
    setNotice("Signed out.");
  } catch (error) {
    setNotice(error.message || "Sign out failed.", true);
  }
});

for (const btn of elements.sectionNavButtons) {
  btn.addEventListener("click", () => {
    const target = btn.dataset.section;
    if (target) switchSection(target);
  });
}

elements.toggleDiffBtn?.addEventListener("click", () => {
  if (!elements.diffSummaryPanel) return;
  const nextHidden = !elements.diffSummaryPanel.hidden;
  elements.diffSummaryPanel.hidden = nextHidden;
  elements.toggleDiffBtn.setAttribute("aria-expanded", String(!nextHidden));
});

elements.discardChangesBtn?.addEventListener("click", () => {
  if (!state.baselineContent) return;
  const changes = computeChanges(state.baselineContent, state.workingContent);
  if (!changes.length) return;
  if (!window.confirm(`Discard all ${changes.length} unsaved change(s)?`)) return;
  state.workingContent = deepClone(state.baselineContent);
  renderAllSections();
  if (elements.diffSummaryPanel) elements.diffSummaryPanel.hidden = true;
  elements.toggleDiffBtn?.setAttribute("aria-expanded", "false");
  setNotice("All unsaved changes discarded.");
});

elements.updateLiveBtn?.addEventListener("click", () => {
  handleUpdateLiveWebsite();
});

elements.historyDrawerBtn?.addEventListener("click", () => {
  if (!elements.historyDrawer) return;
  renderHistoryDrawer();
  elements.historyDrawer.hidden = false;
});

elements.closeHistoryBtn?.addEventListener("click", () => {
  if (elements.historyDrawer) elements.historyDrawer.hidden = true;
});

elements.historyDrawer?.addEventListener("click", (event) => {
  if (event.target === elements.historyDrawer) {
    elements.historyDrawer.hidden = true;
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && elements.historyDrawer && !elements.historyDrawer.hidden) {
    elements.historyDrawer.hidden = true;
  }
});

elements.addProjectBtn?.addEventListener("click", () => {
  if (!state.workingContent || !canEdit()) return;
  const existingSlugs = new Set((state.workingContent.projects || []).map((p) => p.slug));
  const slug = uniqueSlug("new-project", existingSlugs);
  const newProject = {
    id: generateUuid(),
    slug,
    title: "New Project",
    category_label: "",
    description: "",
    problem_statement: "",
    context: "",
    status_label: "In Progress",
    github_url: null,
    demo_url: null,
    visual_key: "default",
    is_featured: false,
    show_in_resume: true,
    sort_order: (state.workingContent.projects || []).length
  };
  state.workingContent.projects.push(newProject);
  renderProjectsSection();
  onContentMutated();
});

elements.addSkillBtn?.addEventListener("click", () => {
  if (!state.workingContent || !canEdit()) return;
  const defaultCategoryId = state.workingContent.skillCategories?.[0]?.id;
  if (!defaultCategoryId) {
    setNotice("Cannot add a skill because no skill categories exist in this release.", true);
    return;
  }
  state.workingContent.skills.push({
    id: generateUuid(),
    category_id: defaultCategoryId,
    name: "New Skill",
    description: "",
    status_label: "",
    proficiency: null,
    icon_text: "",
    is_visible: true,
    sort_order: (state.workingContent.skills || []).length
  });
  renderSkillsSection();
  onContentMutated();
});

elements.addEducationBtn?.addEventListener("click", () => {
  if (!state.workingContent || !canEdit()) return;
  state.workingContent.education.push({
    id: generateUuid(),
    institution: "New Institution",
    degree: "",
    field_of_study: "",
    location: "",
    start_date: null,
    end_date: null,
    graduation_label: "",
    grade_label: "",
    is_current: false,
    description: "",
    sort_order: (state.workingContent.education || []).length
  });
  renderEducationSection();
  onContentMutated();
});

elements.addMilestoneBtn?.addEventListener("click", () => {
  if (!state.workingContent || !canEdit()) return;
  state.workingContent.learningMilestones.push({
    id: generateUuid(),
    label: "",
    title: "New Milestone",
    description: "",
    achieved_at: null,
    sort_order: (state.workingContent.learningMilestones || []).length
  });
  renderEducationSection();
  onContentMutated();
});

elements.addSocialBtn?.addEventListener("click", () => {
  if (!state.workingContent || !canEdit()) return;
  state.workingContent.socialLinks.push({
    id: generateUuid(),
    label: "New Link",
    url: "https://example.com",
    accessible_label: "",
    sort_order: (state.workingContent.socialLinks || []).length
  });
  renderSocialAndResumeSection();
  onContentMutated();
});

elements.applyJsonBtn?.addEventListener("click", () => {
  if (!elements.contentJson || !canEdit()) return;
  let parsed;
  try {
    parsed = JSON.parse(elements.contentJson.value);
  } catch {
    setNotice("Invalid JSON syntax in the Advanced JSON editor.", true);
    return;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    setNotice("The content document must be a JSON object.", true);
    return;
  }
  const missingKeys = REQUIRED_COLLECTIONS.filter((key) => !(key in parsed));
  if (missingKeys.length > 0) {
    setNotice(`JSON is missing required collections: ${missingKeys.join(", ")}.`, true);
    return;
  }
  state.workingContent = parsed;
  renderAllSections();
  setNotice("JSON applied to the editor. Review your changes and click Update Live Website when ready.");
});

// --- Bootstrap ---

const initialize = async () => {
  try {
    const result = await apiRequest("/auth/session");
    state.csrfToken = result.csrfToken;
    state.admin = result.admin;
    showAuthenticatedWorkspace();
    await loadInitialWorkspaceData();
  } catch (error) {
    showLogin();
    if (error.status !== 401) {
      setNotice(error.message || "Unable to verify session.", true);
    }
  }
};

initialize();
