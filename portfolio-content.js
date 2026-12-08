(function attachPortfolioContent(global, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  global.PortfolioContent = api;
})(globalThis, () => {
  const ordered = (items) => [...items].sort((left, right) => left.sort_order - right.sort_order);
  const requireArray = (content, key) => {
    if (!Array.isArray(content[key])) throw new TypeError(`Published content field "${key}" must be an array.`);
    return content[key];
  };

  const mapPublishedContent = (content) => {
    if (!content || typeof content !== "object" || Array.isArray(content)) {
      throw new TypeError("Published portfolio content must be an object.");
    }

    const categories = requireArray(content, "projectCategories");
    const technologies = requireArray(content, "technologies");
    const categoryById = new Map(categories.map((category) => [category.id, category]));
    const technologyById = new Map(technologies.map((technology) => [technology.id, technology]));
    const categoryAssignments = new Map();
    const technologyAssignments = new Map();
    const projectItems = new Map();
    const skillCategories = requireArray(content, "skillCategories");
    const skillCategoryById = new Map(skillCategories.map((category) => [category.id, category]));
    const projectRows = requireArray(content, "projects");
    const projectById = new Map(projectRows.map((project) => [project.id, project]));

    for (const assignment of requireArray(content, "projectCategoryAssignments")) {
      const category = categoryById.get(assignment.category_id);
      if (!projectById.has(assignment.project_id) || !category) {
        throw new TypeError("Published project category assignment has an invalid relationship.");
      }
      const assignments = categoryAssignments.get(assignment.project_id) || [];
      assignments.push(category.slug);
      categoryAssignments.set(assignment.project_id, assignments);
    }

    for (const assignment of requireArray(content, "projectTechnologies")) {
      const technology = technologyById.get(assignment.technology_id);
      if (!projectById.has(assignment.project_id) || !technology) {
        throw new TypeError("Published project technology assignment has an invalid relationship.");
      }
      const assignments = technologyAssignments.get(assignment.project_id) || [];
      assignments.push({ sort_order: assignment.sort_order, name: technology.name });
      technologyAssignments.set(assignment.project_id, assignments);
    }

    for (const item of requireArray(content, "projectContentItems")) {
      if (!projectById.has(item.project_id)) {
        throw new TypeError("Published project content item has an invalid relationship.");
      }
      const items = projectItems.get(item.project_id) || [];
      items.push(item);
      projectItems.set(item.project_id, items);
    }

    const projects = ordered(projectRows).map((project) => {
      const items = ordered(projectItems.get(project.id) || []);
      return {
        id: project.slug,
        title: project.title,
        categoryLabel: project.category_label,
        categories: categoryAssignments.get(project.id) || [],
        description: project.description,
        problem: project.problem_statement,
        context: project.context,
        technologies: ordered(technologyAssignments.get(project.id) || []).map((item) => item.name),
        features: items.filter((item) => item.item_type === "feature").map((item) => item.content),
        contribution: items.filter((item) => item.item_type === "contribution").map((item) => item.content),
        status: project.status_label,
        github: project.github_url || "",
        demo: project.demo_url || "",
        visual: project.visual_key,
        featured: Boolean(project.is_featured),
        showInResume: Boolean(project.show_in_resume)
      };
    });

    const skills = ordered(requireArray(content, "skills")).map((skill) => {
      const category = skillCategoryById.get(skill.category_id);
      if (!category) throw new TypeError("Published skill has an invalid category.");
      const status = skill.status_label || "";
      const statusClass = /familiar/i.test(status) ? "familiar"
        : /learn|develop/i.test(status) ? "learning"
          : /planned/i.test(status) ? "planned"
            : "using";
      return {
        name: skill.name,
        group: category.name,
        category: category.slug,
        categoryLabel: category.name.toUpperCase(),
        status,
        statusClass,
        description: skill.description,
        icon: skill.icon_text,
        iconClass: ""
      };
    });

    const featuredProjects = ordered(requireArray(content, "featuredProjects")).map((item) => {
      const project = projectById.get(item.project_id);
      if (!project) throw new TypeError("Published featured project has an invalid relationship.");
      return project.slug;
    });

    return {
      profile: content.profile,
      homepage: content.homepage,
      resume: content.resume,
      sections: ordered(requireArray(content, "sections")),
      projectCategories: ordered(categories),
      projects,
      featuredProjectIds: featuredProjects,
      skillCategories: ordered(skillCategories),
      skills,
      education: ordered(requireArray(content, "education")),
      experience: ordered(requireArray(content, "experience")),
      certifications: ordered(requireArray(content, "certifications")),
      learningMilestones: ordered(requireArray(content, "learningMilestones")),
      socialLinks: ordered(requireArray(content, "socialLinks")),
      theme: content.theme,
      background: content.background
    };
  };

  return Object.freeze({ mapPublishedContent });
});
