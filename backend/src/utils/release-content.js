const COLLECTIONS = Object.freeze([
  {
    key: "profile",
    table: "profiles",
    single: true,
    columns: [
      "full_name", "professional_title", "email", "phone", "location",
      "biography", "about_interest", "project_experience", "learning_approach", "resume_url"
    ],
    orderBy: ""
  },
  {
    key: "homepage",
    table: "homepage_content",
    single: true,
    columns: [
      "hero_eyebrow", "hero_title", "hero_subtitle", "hero_intro",
      "primary_cta_label", "secondary_cta_label", "trajectory_title", "trajectory_intro",
      "projects_title", "projects_intro"
    ],
    orderBy: ""
  },
  {
    key: "resume",
    table: "resume_content",
    single: true,
    columns: ["summary", "show_contact"],
    orderBy: ""
  },
  {
    key: "sections",
    table: "sections",
    columns: ["section_key", "label", "is_visible", "sort_order"],
    orderBy: "sort_order, section_key"
  },
  {
    key: "projects",
    table: "projects",
    columns: [
      "id", "slug", "title", "category_label", "description", "problem_statement",
      "context", "status_label", "github_url", "demo_url", "visual_key",
      "is_featured", "show_in_resume", "sort_order"
    ],
    orderBy: "sort_order, id"
  },
  {
    key: "projectCategories",
    table: "project_categories",
    columns: ["id", "slug", "label", "sort_order"],
    orderBy: "sort_order, id"
  },
  {
    key: "projectCategoryAssignments",
    table: "project_category_assignments",
    columns: ["project_id", "category_id"],
    orderBy: "project_id, category_id"
  },
  {
    key: "technologies",
    table: "technologies",
    columns: ["id", "name"],
    cloneColumns: ["id", "name", "normalized_name"],
    orderBy: "name, id"
  },
  {
    key: "projectTechnologies",
    table: "project_technologies",
    columns: ["project_id", "technology_id", "sort_order"],
    orderBy: "project_id, sort_order, technology_id"
  },
  {
    key: "projectContentItems",
    table: "project_content_items",
    columns: ["project_id", "item_type", "sort_order", "content"],
    orderBy: "project_id, CASE item_type WHEN 'feature' THEN 0 WHEN 'contribution' THEN 1 ELSE 2 END, sort_order"
  },
  {
    key: "featuredProjects",
    table: "homepage_featured_projects",
    columns: ["project_id", "sort_order"],
    orderBy: "sort_order, project_id"
  },
  {
    key: "skillCategories",
    table: "skill_categories",
    columns: ["id", "slug", "name", "sort_order"],
    orderBy: "sort_order, id"
  },
  {
    key: "skills",
    table: "skills",
    columns: [
      "id", "category_id", "name", "description", "status_label",
      "proficiency", "icon_text", "is_visible", "sort_order"
    ],
    orderBy: "category_id, sort_order, id"
  },
  {
    key: "education",
    table: "education_entries",
    columns: [
      "id", "institution", "degree", "field_of_study", "location", "start_date",
      "end_date", "graduation_label", "grade_label", "is_current", "description", "sort_order"
    ],
    orderBy: "sort_order, id"
  },
  {
    key: "experience",
    table: "experience_entries",
    columns: [
      "id", "title", "organization", "location", "start_date", "end_date",
      "is_current", "description", "sort_order"
    ],
    orderBy: "sort_order, id"
  },
  {
    key: "certifications",
    table: "certifications",
    columns: [
      "id", "name", "issuer", "issue_date", "expiry_date",
      "credential_url", "description", "sort_order"
    ],
    orderBy: "sort_order, id"
  },
  {
    key: "learningMilestones",
    table: "learning_milestones",
    columns: ["id", "label", "title", "description", "achieved_at", "sort_order"],
    orderBy: "sort_order, id"
  },
  {
    key: "socialLinks",
    table: "social_links",
    columns: ["id", "label", "url", "accessible_label", "sort_order"],
    orderBy: "sort_order, id"
  },
  {
    key: "theme",
    table: "theme_settings",
    single: true,
    columns: [
      "primary_background_color", "secondary_background_color", "primary_text_color",
      "secondary_text_color", "muted_text_color", "accent_color", "highlight_color",
      "border_color", "card_background_color", "button_background_color",
      "heading_font", "body_font", "accent_font", "card_radius_px",
      "border_intensity", "card_surface", "section_spacing_px"
    ],
    orderBy: ""
  },
  {
    key: "background",
    table: "background_settings",
    single: true,
    columns: [
      "particle_count_desktop", "particle_count_mobile", "particle_speed_multiplier",
      "connection_distance_multiplier", "glow_intensity", "parallax_strength",
      "background_opacity", "palette_key"
    ],
    orderBy: ""
  }
]);

const cloneReleaseContent = async (connection, sourceReleaseId, targetReleaseId) => {
  for (const collection of COLLECTIONS) {
    const cloneColumns = collection.cloneColumns || collection.columns;
    const columnNames = ["release_id", ...cloneColumns].join(", ");
    const selectedNames = cloneColumns.join(", ");
    await connection.execute(
      `INSERT INTO ${collection.table} (${columnNames})
       SELECT ?, ${selectedNames} FROM ${collection.table} WHERE release_id = ?`,
      [targetReleaseId, sourceReleaseId]
    );
  }
};

const replaceReleaseContent = async (connection, releaseId, content) => {
  for (const collection of [...COLLECTIONS].reverse()) {
    await connection.execute(
      `DELETE FROM ${collection.table} WHERE release_id = ?`,
      [releaseId]
    );
  }

  for (const collection of COLLECTIONS) {
    const item = content[collection.key];
    const rows = collection.single ? (item ? [item] : []) : item;
    if (!rows.length) continue;

    const columns = [...collection.columns];
    if (collection.cloneColumns) {
      columns.push(...collection.cloneColumns.filter((column) => !columns.includes(column)));
    }
    const insertColumns = ["release_id", ...columns];
    const rowPlaceholders = `(${insertColumns.map(() => "?").join(", ")})`;
    const values = [];
    for (const row of rows) {
      values.push(releaseId);
      for (const column of collection.columns) values.push(row[column]);
      for (const column of (collection.cloneColumns || []).filter((name) => !collection.columns.includes(name))) {
        values.push(column === "normalized_name" ? row.name.normalize("NFKC").trim().toLowerCase() : row[column]);
      }
    }
    await connection.execute(
      `INSERT INTO ${collection.table} (${insertColumns.join(", ")})
       VALUES ${rows.map(() => rowPlaceholders).join(", ")}`,
      values
    );
  }
};

const loadReleaseContent = async (executor, releaseId) => {
  const entries = [];

  for (const collection of COLLECTIONS) {
    const columns = collection.columns.join(", ");
    const order = collection.orderBy ? ` ORDER BY ${collection.orderBy}` : "";
    const [rows] = await executor.execute(
      `SELECT ${columns} FROM ${collection.table} WHERE release_id = ?${order}`,
      [releaseId]
    );

    const normalizedRows = rows.map((row) => {
      for (const field of DATE_FIELDS) {
        if (row[field] instanceof Date) {
          const year = String(row[field].getFullYear()).padStart(4, "0");
          const month = String(row[field].getMonth() + 1).padStart(2, "0");
          const day = String(row[field].getDate()).padStart(2, "0");
          row[field] = `${year}-${month}-${day}`;
        }
      }

      for (const field of BOOLEAN_FIELDS) {
        if (field in row && row[field] !== null) {
          row[field] = Boolean(row[field]);
        }
      }

      return row;
    });

    entries.push([
      collection.key,
      collection.single ? normalizedRows[0] || null : normalizedRows
    ]);
  }

  return Object.fromEntries(entries);
};

const DATE_FIELDS = new Set([
  "start_date", "end_date", "issue_date", "expiry_date", "achieved_at"
]);
const BOOLEAN_FIELDS = new Set([
  "show_contact", "is_visible", "is_featured", "show_in_resume", "is_current"
]);

module.exports = {
  COLLECTIONS,
  cloneReleaseContent,
  loadReleaseContent,
  replaceReleaseContent
};
