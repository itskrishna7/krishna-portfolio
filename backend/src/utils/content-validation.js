const { COLLECTIONS } = require("./release-content");
const { HttpError } = require("./http-error");

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const sectionKeys = new Set(["home", "about", "skills", "projects", "education", "contact", "experience", "resume", "certifications"]);
const fonts = new Set(["Space Grotesk", "Inter", "JetBrains Mono"]);
const categories = Object.freeze({
  profile: {
    full_name: ["string", 160, 1], professional_title: ["string", 200],
    email: ["email", 254, 0, true], phone: ["string", 50, 0, true],
    location: ["string", 160], biography: ["string", 20000],
    about_interest: ["string", 10000], project_experience: ["string", 10000],
    learning_approach: ["string", 10000], resume_url: ["url", 2048, 0, true]
  },
  homepage: {
    hero_eyebrow: ["string", 160], hero_title: ["string", 240, 1],
    hero_subtitle: ["string", 300], hero_intro: ["string", 12000],
    primary_cta_label: ["string", 100], secondary_cta_label: ["string", 100],
    trajectory_title: ["string", 240], trajectory_intro: ["string", 12000],
    projects_title: ["string", 240], projects_intro: ["string", 12000]
  },
  resume: { summary: ["string", 12000], show_contact: ["boolean"] },
  sections: {
    section_key: ["section"], label: ["string", 120],
    is_visible: ["boolean"], sort_order: ["integer", 0, 65535]
  },
  projects: {
    id: ["uuid"], slug: ["slug", 100], title: ["string", 240, 1],
    category_label: ["string", 160], description: ["string", 12000],
    problem_statement: ["string", 12000], context: ["string", 12000],
    status_label: ["string", 80], github_url: ["url", 2048, 0, true],
    demo_url: ["url", 2048, 0, true], visual_key: ["pattern", /^[a-z0-9-]{1,60}$/],
    is_featured: ["boolean"], show_in_resume: ["boolean"],
    sort_order: ["integer", 0, 65535]
  },
  projectCategories: {
    id: ["uuid"], slug: ["slug", 80], label: ["string", 120, 1],
    sort_order: ["integer", 0, 65535]
  },
  projectCategoryAssignments: { project_id: ["uuid"], category_id: ["uuid"] },
  technologies: { id: ["uuid"], name: ["string", 100, 1] },
  projectTechnologies: {
    project_id: ["uuid"], technology_id: ["uuid"], sort_order: ["integer", 0, 65535]
  },
  projectContentItems: {
    project_id: ["uuid"], item_type: ["enum", ["feature", "contribution"]],
    sort_order: ["integer", 0, 65535], content: ["string", 4000, 1]
  },
  featuredProjects: { project_id: ["uuid"], sort_order: ["integer", 0, 65535] },
  skillCategories: {
    id: ["uuid"], slug: ["slug", 80], name: ["string", 120, 1],
    sort_order: ["integer", 0, 65535]
  },
  skills: {
    id: ["uuid"], category_id: ["uuid"], name: ["string", 140, 1],
    description: ["string", 10000], status_label: ["string", 80],
    proficiency: ["integer", 0, 100, true], icon_text: ["string", 32],
    is_visible: ["boolean"], sort_order: ["integer", 0, 65535]
  },
  education: {
    id: ["uuid"], institution: ["string", 200, 1], degree: ["string", 160],
    field_of_study: ["string", 160], location: ["string", 160],
    start_date: ["date", 0, 0, true], end_date: ["date", 0, 0, true],
    graduation_label: ["string", 100], grade_label: ["string", 80],
    is_current: ["boolean"], description: ["string", 12000],
    sort_order: ["integer", 0, 65535]
  },
  experience: {
    id: ["uuid"], title: ["string", 180, 1], organization: ["string", 200, 1],
    location: ["string", 160], start_date: ["date", 0, 0, true], end_date: ["date", 0, 0, true],
    is_current: ["boolean"], description: ["string", 12000], sort_order: ["integer", 0, 65535]
  },
  certifications: {
    id: ["uuid"], name: ["string", 200, 1], issuer: ["string", 200, 1],
    issue_date: ["date", 0, 0, true], expiry_date: ["date", 0, 0, true],
    credential_url: ["url", 2048, 0, true], description: ["string", 12000],
    sort_order: ["integer", 0, 65535]
  },
  learningMilestones: {
    id: ["uuid"], label: ["string", 120], title: ["string", 200, 1],
    description: ["string", 12000], achieved_at: ["date", 0, 0, true],
    sort_order: ["integer", 0, 65535]
  },
  socialLinks: {
    id: ["uuid"], label: ["string", 80, 1], url: ["url", 2048, 1],
    accessible_label: ["string", 160], sort_order: ["integer", 0, 65535]
  },
  theme: {
    primary_background_color: ["color"], secondary_background_color: ["color"],
    primary_text_color: ["color"], secondary_text_color: ["color"],
    muted_text_color: ["color"], accent_color: ["color"], highlight_color: ["color"],
    border_color: ["color"], card_background_color: ["color"],
    button_background_color: ["color"], heading_font: ["font"], body_font: ["font"],
    accent_font: ["font"], card_radius_px: ["decimal", 0, 40, false, 1],
    border_intensity: ["decimal", 0, 1, false, 2],
    card_surface: ["enum", ["solid", "translucent"]],
    section_spacing_px: ["integer", 16, 160]
  },
  background: {
    particle_count_desktop: ["integer", 120, 520],
    particle_count_mobile: ["integer", 40, 180],
    particle_speed_multiplier: ["decimal", 0.25, 2, false, 2],
    connection_distance_multiplier: ["decimal", 0.5, 1.5, false, 2],
    glow_intensity: ["decimal", 0, 1, false, 2], parallax_strength: ["decimal", 0, 1, false, 2],
    background_opacity: ["decimal", 0, 1, false, 2], palette_key: ["enum", ["chromatic-dimension"]]
  }
});

const invalid = (path, reason = "has an invalid value") => {
  throw new HttpError(400, "INVALID_CONTENT_DOCUMENT", `${path} ${reason}.`);
};

const normalizeValue = (value, rule, path) => {
  const [type, first, second, nullable, decimalPlaces] = rule;
  if (value === null && nullable) return null;
  if (type === "string" || type === "url" || type === "email" || type === "slug" || type === "pattern" || type === "color" || type === "font" || type === "enum" || type === "section" || type === "uuid" || type === "date") {
    if (typeof value !== "string") invalid(path, "must be a string");
    const minimumLength = type === "string" ? (second || 0) : type === "email" || type === "url" ? (second || 0) : 0;
    const maximumLength = type === "string" || type === "url" || type === "email" || type === "slug" ? first : 2048;
    if (value.length < minimumLength || value.length > maximumLength) invalid(path, "has an invalid length");
    if (type === "string") return value;
    if (type === "uuid" && !uuidPattern.test(value)) invalid(path, "must be a UUID");
    if (type === "slug" && !slugPattern.test(value)) invalid(path, "must be a lowercase URL slug");
    if (type === "pattern" && !first.test(value)) invalid(path);
    if (type === "color" && !/^#[0-9a-fA-F]{6}$/.test(value)) invalid(path, "must be a six-digit hex color");
    if (type === "font" && !fonts.has(value)) invalid(path, "is not an allowed font");
    if (type === "enum" && !first.includes(value)) invalid(path, "is not an allowed option");
    if (type === "section" && !sectionKeys.has(value)) invalid(path, "is not a supported section");
    if (type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) invalid(path, "must be a valid email address");
    if (type === "url") {
      let parsed;
      try {
        parsed = new URL(value);
      } catch {
        invalid(path, "must be a valid HTTPS URL");
      }
      if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password || /\s/.test(value)) {
        invalid(path, "must be a valid HTTPS URL");
      }
    }
    if (type === "date") {
      if (!datePattern.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ||
        new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) {
        invalid(path, "must be a valid YYYY-MM-DD date");
      }
    }
    return value;
  }
  if (type === "boolean") {
    if (typeof value === "boolean") return value;
    if (value === 0 || value === 1) return Boolean(value);
    invalid(path, "must be a boolean");
  }
  if (type === "integer" || type === "decimal") {
    const numericValue = typeof value === "number" ? value
      : typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value) ? Number(value)
        : NaN;
    if (!Number.isFinite(numericValue) || numericValue < first || numericValue > second) {
      invalid(path, "is outside the allowed range");
    }
    if (type === "integer" && !Number.isInteger(numericValue)) invalid(path, "must be an integer");
    if (decimalPlaces !== undefined && Number(numericValue.toFixed(decimalPlaces)) !== numericValue) {
      invalid(path, `must have no more than ${decimalPlaces} decimal places`);
    }
    return numericValue;
  }
  invalid(path);
};

const validateRow = (row, key, index) => {
  if (!row || typeof row !== "object" || Array.isArray(row)) invalid(`${key}[${index}]`, "must be an object");
  const schema = categories[key];
  const expected = Object.keys(schema).sort();
  const actual = Object.keys(row).sort();
  if (actual.length !== expected.length || actual.some((field, position) => field !== expected[position])) {
    invalid(`${key}[${index}]`, "has missing or unsupported fields");
  }
  const normalized = {};
  for (const [field, rule] of Object.entries(schema)) {
    normalized[field] = normalizeValue(row[field], rule, `${key}[${index}].${field}`);
  }
  return normalized;
};

const validateContentDocument = (document) => {
  if (!document || typeof document !== "object" || Array.isArray(document)) {
    invalid("content", "must be an object");
  }
  const expectedKeys = COLLECTIONS.map(({ key }) => key).sort();
  const actualKeys = Object.keys(document).sort();
  if (actualKeys.length !== expectedKeys.length || actualKeys.some((key, index) => key !== expectedKeys[index])) {
    invalid("content", "must include every supported collection and no unknown fields");
  }

  const normalized = {};
  let totalRows = 0;
  for (const collection of COLLECTIONS) {
    const value = document[collection.key];
    if (collection.single) {
      normalized[collection.key] = value === null ? null : validateRow(value, collection.key, 0);
    } else {
      if (!Array.isArray(value) || value.length > 500) invalid(collection.key, "must be an array of no more than 500 items");
      totalRows += value.length;
      normalized[collection.key] = value.map((row, index) => validateRow(row, collection.key, index));
    }
  }
  if (totalRows > 1000) invalid("content", "contains too many records");
  return normalized;
};

module.exports = { validateContentDocument };
