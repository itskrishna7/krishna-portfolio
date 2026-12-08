const test = require("node:test");
const assert = require("node:assert/strict");
const { mapPublishedContent } = require("../../portfolio-content");
const { loadReleaseContent } = require("../src/utils/release-content");

const uuid = (number) => `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;

const makeContent = () => ({
  profile: { full_name: "Portfolio Owner" },
  homepage: {},
  resume: {},
  sections: [{ section_key: "projects", sort_order: 0 }],
  projects: [
    {
      id: uuid(1), slug: "first-project", title: "First", category_label: "Web",
      description: "Description", problem_statement: "Problem", context: "",
      status_label: "Live", github_url: null, demo_url: "https://example.com",
      visual_key: "web", is_featured: true, show_in_resume: true, sort_order: 0
    }
  ],
  projectCategories: [{ id: uuid(2), slug: "web", label: "Web Development", sort_order: 0 }],
  projectCategoryAssignments: [{ project_id: uuid(1), category_id: uuid(2) }],
  technologies: [{ id: uuid(3), name: "JavaScript" }],
  projectTechnologies: [{ project_id: uuid(1), technology_id: uuid(3), sort_order: 0 }],
  projectContentItems: [
    { project_id: uuid(1), item_type: "feature", sort_order: 0, content: "A feature" },
    { project_id: uuid(1), item_type: "contribution", sort_order: 0, content: "A contribution" }
  ],
  featuredProjects: [{ project_id: uuid(1), sort_order: 0 }],
  skillCategories: [{ id: uuid(4), slug: "programming", name: "Programming", sort_order: 0 }],
  skills: [{
    id: uuid(5), category_id: uuid(4), name: "JavaScript", description: "Used in projects",
    status_label: "Learning", proficiency: null, icon_text: "JS", is_visible: true, sort_order: 0
  }],
  education: [],
  experience: [],
  certifications: [],
  learningMilestones: [],
  socialLinks: [],
  theme: {},
  background: {}
});

test("maps linked published projects, technologies, categories, and content items", () => {
  const mapped = mapPublishedContent(makeContent());
  assert.deepEqual(mapped.projects[0], {
    id: "first-project",
    title: "First",
    categoryLabel: "Web",
    categories: ["web"],
    description: "Description",
    problem: "Problem",
    context: "",
    technologies: ["JavaScript"],
    features: ["A feature"],
    contribution: ["A contribution"],
    status: "Live",
    github: "",
    demo: "https://example.com",
    visual: "web",
    featured: true,
    showInResume: true
  });
  assert.deepEqual(mapped.featuredProjectIds, ["first-project"]);
  assert.equal(mapped.skills[0].statusClass, "learning");
});

test("loads project features before contributions regardless of lexical order", async () => {
  const statements = [];
  await loadReleaseContent({
    async execute(sql) {
      statements.push(sql);
      return [[]];
    }
  }, uuid(1));

  const query = statements.find((statement) => statement.includes("FROM project_content_items"));
  const featureOrder = query.indexOf("WHEN 'feature' THEN 0");
  const contributionOrder = query.indexOf("WHEN 'contribution' THEN 1");
  assert.ok(featureOrder >= 0);
  assert.ok(contributionOrder > featureOrder);
  assert.match(query, /ORDER BY project_id, CASE item_type WHEN 'feature' THEN 0 WHEN 'contribution' THEN 1 ELSE 2 END, sort_order/);
});

test("rejects published content with broken foreign-key relationships", () => {
  const content = makeContent();
  content.projectTechnologies[0].technology_id = uuid(99);
  assert.throws(() => mapPublishedContent(content), /invalid relationship/);
});
