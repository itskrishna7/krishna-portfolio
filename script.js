const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector(".nav-links");
const header = document.querySelector(".site-header");
let filterButtons = [...document.querySelectorAll(".filter-button")];
const skillCardGrid = document.querySelector(".skill-card-grid");
const projectShowcase = document.querySelector("#project-showcase");
const homeFeaturedProjects = document.querySelector("#home-featured-projects");
let projectFilters = [...document.querySelectorAll(".project-filter")];
const projectModal = document.querySelector("#project-modal");
const modalCloseButtons = document.querySelectorAll("[data-modal-close]");
const achievementGrid = document.querySelector("#achievement-grid");
const resumeProjectList = document.querySelector("#resume-projects");
const resumeSkillList = document.querySelector("#resume-skills");
const learningTimeline = document.querySelector(".growth-timeline");
const backToTop = document.querySelector("#back-to-top");
const modalFocusableSelector = "button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled])";
let lastFocusedElement = null;
let homepageContent = null;
let resumeContent = null;
let cmsSocialLinks = [];
let hasPublishedContent = false;
let featuredProjectIds = ["batch-printing", "elevix"];
let selectedProjectFilter = "all";
let selectedSkillFilter = "all";

const portfolioData = {
  person: {
    name: "Krishna Prasad Kurmi",
    firstName: "Krishna",
    email: "itsmekrishna077@gmail.com",
    github: "itskrishna7",
    linkedin: "krishnaprasadkurmi7",
    leetcode: "kurmikrishna7"
  },
  profile: {
    aboutInterest: "I’m interested in backend development and in understanding how applications work behind the scenes. I enjoy working through programming fundamentals, breaking down problems, and learning how thoughtful logic can become reliable software.",
    projectExperience: "applying web and backend technologies in full-stack projects",
    learningApproach: "I’m still early in my journey, building it one concept, challenge, and project at a time."
  },
  education: {
    institution: "BMS Institute of Technology & Management",
    degree: "Bachelor of Engineering",
    branch: "Computer Science & Engineering",
    semester: "Third semester",
    expectedGraduation: "2029",
    programmingFocus: "C and C++",
    currentFocus: "Data Structures and Algorithms",
    careerInterest: "Backend Development"
  },
  skills: [
    { name: "C", group: "Programming", category: "programming", categoryLabel: "PROGRAMMING", status: "Familiar", statusClass: "familiar", description: "Building a solid base in procedural programming and core programming logic.", icon: "C", iconClass: "icon-c" },
    { name: "C++", group: "Programming", category: "programming", categoryLabel: "PROGRAMMING", status: "Familiar", statusClass: "familiar", description: "Strengthening object-oriented programming and problem-solving fundamentals.", icon: "C++", iconClass: "icon-cpp" },
    { name: "Data Structures & Algorithms", group: "Fundamentals", category: "fundamentals", categoryLabel: "FUNDAMENTALS", status: "Learning", statusClass: "learning", description: "Learning how to organize data and approach problems with better logic.", icon: "DSA", iconClass: "icon-dsa" },
    { name: "Problem Solving", group: "Fundamentals", category: "fundamentals", categoryLabel: "FUNDAMENTALS", status: "Developing", statusClass: "learning", description: "Practicing how to break larger challenges into clear, manageable steps.", icon: "◎", iconClass: "icon-problem" },
    { name: "HTML, CSS & JavaScript", group: "Web Development", category: "web", categoryLabel: "WEB DEVELOPMENT", status: "Using", statusClass: "using", description: "Used to build this portfolio and web application interfaces.", icon: "WEB", iconClass: "icon-web" },
    { name: "Git", group: "Tools", category: "tools", categoryLabel: "TOOLS & PLATFORMS", status: "Using", statusClass: "using", description: "Version control for tracking and managing project changes.", icon: "Git", iconClass: "icon-git" },
    { name: "GitHub", group: "Tools", category: "tools", categoryLabel: "TOOLS & PLATFORMS", status: "Profile available", statusClass: "using", description: "Profile for sharing project work and learning progress.", icon: "GH", iconClass: "icon-github" },
    { name: "VS Code", group: "Tools", category: "tools", categoryLabel: "TOOLS & PLATFORMS", status: "Using", statusClass: "using", description: "The editor used while learning, practicing, and building projects.", icon: "VS", iconClass: "icon-vscode" },
    { name: "MongoDB", group: "Data", category: "databases", categoryLabel: "DATABASES", status: "Used in Projects", statusClass: "using", description: "Used in project work for application data storage and management.", icon: "DB", iconClass: "icon-mongodb" }
  ]
};

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "\"": "&quot;",
  "'": "&#39;"
})[character]);

const safeExternalUrl = (value) => {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
};

const getSocialUrl = (label) => cmsSocialLinks.find((link) =>
  link.label.trim().toLowerCase() === label.toLowerCase()
)?.url;

const getPortfolioValue = (path) => {
  if (path === "person.firstName") return portfolioData.person.name.trim().split(/\s+/)[0];
  if (path === "person.role") return portfolioData.person.role || `${portfolioData.education.branch} Student`;
  if (path === "education.degreeShort") return portfolioData.education.degree === "Bachelor of Engineering" ? "BE" : portfolioData.education.degree;
  return path.split(".").reduce((value, key) => value?.[key], portfolioData);
};

const getPortfolioHref = (path) => {
  const value = getPortfolioValue(path);
  if (path === "person.email") return value ? `mailto:${value}` : "";
  if (path === "person.github") return hasPublishedContent ? getSocialUrl("GitHub") || "" : `https://github.com/${value}`;
  if (path === "person.linkedin") return hasPublishedContent ? getSocialUrl("LinkedIn") || "" : `https://www.linkedin.com/in/${value}/`;
  if (path === "person.leetcode") return hasPublishedContent ? getSocialUrl("LeetCode") || "" : `https://leetcode.com/u/${value}/`;
  return value;
};

const renderPortfolioFields = () => {
  document.querySelectorAll("[data-portfolio]").forEach((element) => {
    const value = getPortfolioValue(element.dataset.portfolio);
    if (value !== undefined) element.textContent = value;
  });
  document.querySelectorAll("[data-portfolio-href]").forEach((element) => {
    const value = getPortfolioHref(element.dataset.portfolioHref);
    if (value) {
      if (element.dataset.portfolioHref === "person.email") {
        element.setAttribute("href", `mailto:${portfolioData.person.email}`);
      } else {
        const safeUrl = safeExternalUrl(value);
        if (safeUrl) element.setAttribute("href", safeUrl);
      }
      element.hidden = false;
    } else {
      element.removeAttribute("href");
      element.hidden = true;
    }
  });
  document.querySelectorAll(".footer-copy > span").forEach((element) => {
    element.textContent = `CSE Student | Class of ${portfolioData.education.expectedGraduation}`;
  });
  const aboutLead = document.querySelector("#about-story-lead");
  if (aboutLead) {
    aboutLead.textContent = `I’m ${portfolioData.person.firstName}, a ${portfolioData.education.semester.toLowerCase()} ${portfolioData.education.branch} student at ${portfolioData.education.institution}.`;
  }
  const aboutFocus = document.querySelector("#about-focus");
  if (aboutFocus) {
    aboutFocus.textContent = `Right now, I’m strengthening ${portfolioData.education.programmingFocus} while learning ${portfolioData.education.currentFocus} through practice. ${portfolioData.profile.learningApproach}`;
  }
  const resumeSummary = document.querySelector("#resume-summary");
  if (resumeSummary) {
    resumeSummary.textContent = typeof resumeContent?.summary === "string"
      ? resumeContent.summary
      : `${portfolioData.education.branch} student at ${portfolioData.education.institution}, interested in ${portfolioData.education.careerInterest.toLowerCase()}. Building programming fundamentals through ${portfolioData.education.programmingFocus}, learning ${portfolioData.education.currentFocus}, and ${portfolioData.profile.projectExperience}.`;
  }
  const resumeDetails = document.querySelector(".resume-sidebar-section[aria-labelledby='resume-details-title']");
  if (resumeDetails && typeof resumeContent?.show_contact === "boolean") {
    resumeDetails.hidden = !resumeContent.show_contact;
  }

  if (homepageContent) {
    const setText = (selector, value) => {
      const element = document.querySelector(selector);
      if (element && typeof value === "string") element.textContent = value;
    };
    const setAccentHeading = (selector, value) => {
      const heading = document.querySelector(selector);
      if (!heading || typeof value !== "string") return;
      const words = value.trim().split(/\s+/);
      const accent = document.createElement("span");
      accent.className = "gradient-text";
      accent.textContent = words.pop() || "";
      heading.replaceChildren(document.createTextNode(words.length ? `${words.join(" ")} ` : ""), accent);
    };
    setText(".opening-kicker", homepageContent.hero_eyebrow);
    setText(".opening-role", homepageContent.hero_subtitle);
    setText(".opening-intro", homepageContent.hero_intro);
    setText(".world-intro", homepageContent.trajectory_intro);
    setText(".exhibition-intro-row > p", homepageContent.projects_intro);
    setAccentHeading("#world-title", homepageContent.trajectory_title);
    setAccentHeading("#home-projects-title", homepageContent.projects_title);
    setText(".opening-actions .experience-entry span:first-child", homepageContent.primary_cta_label);
    setText(".opening-hint", homepageContent.secondary_cta_label);
    const featuredCount = document.querySelector(".mono-label");
    if (featuredCount) featuredCount.textContent = `/ ${String(featuredProjectIds.length).padStart(2, "0")} EXHIBITS`;
  }
}

const renderSkillCards = () => {
  if (!skillCardGrid) return;
  skillCardGrid.innerHTML = portfolioData.skills.map((skill) => `
    <article class="skill-card" data-category="${escapeHtml(skill.category)}">
      <span class="skill-card-icon ${escapeHtml(skill.iconClass)}" aria-hidden="true">${escapeHtml(skill.icon)}</span>
      <div class="skill-card-heading"><p class="skill-card-label">${escapeHtml(skill.categoryLabel)}</p><span class="status-badge status-${escapeHtml(skill.statusClass)}">${escapeHtml(skill.status)}</span></div>
      <h3>${escapeHtml(skill.name)}</h3><p>${escapeHtml(skill.description)}</p>
    </article>
  `).join("");
}

const renderTechnologyMarquee = () => {
  const rows = document.querySelectorAll("[data-marquee-row]");
  if (!rows.length) return;
  const splitAt = Math.ceil(portfolioData.skills.length / 2);
  const groups = [portfolioData.skills.slice(0, splitAt), portfolioData.skills.slice(splitAt).reverse()];
  rows.forEach((row, index) => {
    const skills = groups[index];
    if (!skills?.length) return;
    const markup = skills.map((skill) => `
      <span class="marquee-item">
        <span class="marquee-item__mark">${escapeHtml(skill.icon)}</span>
        <span>${escapeHtml(skill.name)}</span>
      </span>
    `).join("");
    row.innerHTML = `<span class="marquee-set">${markup}</span><span class="marquee-set">${markup}</span><span class="marquee-set">${markup}</span>`;
  });
};

const renderResumeSkills = () => {
  if (!resumeSkillList) return;
  const groups = portfolioData.skills.reduce((result, skill) => {
    if (skill.statusClass === "planned") return result;
    result[skill.group] ??= [];
    result[skill.group].push(skill.name);
    return result;
  }, {});
  resumeSkillList.innerHTML = Object.entries(groups).map(([group, skills]) => `
    <div class="resume-skill-group"><h3>${escapeHtml(group)}</h3><p>${skills.map(escapeHtml).join(", ")}</p></div>
  `).join("");
}

// Add verified achievements here when they become available.
let achievements = [];

const renderAchievements = () => {
  if (!achievementGrid) return;
  if (achievements.length === 0) {
    achievementGrid.innerHTML = `<div class="achievement-empty"><span class="achievement-empty-icon" aria-hidden="true">✦</span><h3>Every journey starts somewhere.</h3><p>New milestones will appear here as I progress.</p></div>`;
    return;
  }
  achievementGrid.innerHTML = achievements.map((achievement) => `
    <article class="achievement-card">
      <span class="achievement-card-icon" aria-hidden="true">${escapeHtml(achievement.icon || "✦")}</span>
      <p class="journey-kicker">${escapeHtml(achievement.type)}</p>
      <h3>${escapeHtml(achievement.title)}</h3>
      <p>${escapeHtml(achievement.description)}</p>
    </article>
  `).join("");
};

const renderLearningMilestones = (milestones) => {
  if (!learningTimeline) return;
  learningTimeline.replaceChildren(...milestones.map((milestone, index) => {
    const article = document.createElement("article");
    article.className = "growth-milestone";
    const marker = document.createElement("div");
    marker.className = "growth-marker";
    const number = document.createElement("span");
    number.textContent = String(index + 1).padStart(2, "0");
    marker.append(number);
    const content = document.createElement("div");
    content.className = "growth-content";
    const label = document.createElement("p");
    label.className = "journey-kicker";
    label.textContent = milestone.label || "LEARNING";
    const title = document.createElement("h3");
    title.textContent = milestone.title;
    const description = document.createElement("p");
    description.textContent = milestone.description;
    content.append(label, title, description);
    article.append(marker, content);
    return article;
  }));
};

// Edit this collection when project details, links, or status changes.
let projects = [
  {
    id: "mediverse",
    title: "MediVerse — Hospital Management System",
    categoryLabel: "HOSPITAL OPERATIONS & PATIENT CARE",
    categories: ["web", "backend", "healthcare"],
    description: "A full-stack hospital operations platform that brings patient care and administrative workflows together, with role-aware workspaces, a patient portal, and operational analytics.",
    problem: "Hospitals coordinate clinical care and administrative work across many teams. MediVerse brings those workflows into one application while protecting sensitive actions with role-based access.",
    technologies: ["React", "TypeScript", "Vite", "Node.js", "REST API", "Prisma", "PostgreSQL", "Neon"],
    features: ["Provide role-based access for administrators, clinicians, nurses, receptionists, pharmacy, laboratory, billing, and patient users.", "Manage patient records, appointments, admissions and discharge checklists, clinical documentation, prescriptions, nursing tasks, emergency triage, and laboratory workflows.", "Offer a patient portal for appointment requests, care-journey information, results, billing details, and controlled family access.", "Support billing, insurance, radiology, operating theatre, blood bank, ambulance, equipment, and housekeeping workflows.", "Show hospital activity, live operational metrics, alerts, explainable forecasts, briefings, configurable notifications, and hypothetical simulations.", "Export FHIR R4 data through authorized, audit-logged workflows; support MFA, session handling, light and dark themes, responsive navigation, and keyboard-accessible command search."],
    contribution: ["Built a role-aware hospital management experience spanning clinical care, hospital operations, and patient-facing workflows.", "Connected a React and TypeScript frontend to a Node.js REST API backed by Prisma and PostgreSQL on Neon.", "Added operational analytics, patient portal flows, and authorization- and audit-aware workflows."],
    context: "The supplied dashboard screenshot shows the backend unavailable in that environment. Database integration tests, migration recovery, backup/restore, and performance verification remain pending or blocked until documented results are available. No production deployment or ABDM certification is claimed.",
    status: "Backend pending",
    github: "",
    demo: "https://hospital-management-system-pied-sigma.vercel.app/",
    visual: "mediverse",
    featured: true,
    screenshots: [
      { src: "project-images/mediverse-login.webp", alt: "MediVerse secure hospital workspace sign-in page." },
      { src: "project-images/mediverse-dashboard.webp", alt: "MediVerse dark hospital dashboard with role-aware navigation and a message that hospital data is unavailable because the backend is unavailable in this environment." },
      { src: "project-images/mediverse-patient-portal.webp", alt: "MediVerse patient portal account registration form with patient verification details." }
    ]
  },
  {
    id: "namma-raksha",
    title: "Namma Raksha — Smart Ambulance Dispatch System",
    categoryLabel: "AI & HEALTHCARE TECHNOLOGY",
    categories: ["healthcare", "backend", "web"],
    description: "A real-time emergency response platform that classifies medical emergencies, recommends suitable ambulances and hospitals, and visualizes dispatch routes on an interactive map.",
    problem: "During emergencies, dispatchers must quickly evaluate severity, identify an appropriate ambulance, select a suitable hospital, and coordinate the response. Manual decision-making can cause delays when distance, traffic, medical equipment, hospital specialization, and bed availability all need to be considered.",
    technologies: ["Next.js", "React", "TypeScript", "Tailwind CSS", "Leaflet", "React Leaflet", "OSRM", "MongoDB", "Mongoose", "Recharts", "Web Speech API"],
    features: ["Emergency intake through a dispatch form with SOS workflow.", "Rule-based AI-assisted triage from P1 Critical to P4 Minor.", "Medical specialization detection for trauma, cardiac, burns, pediatric, and neurological cases.", "Multi-factor ambulance selection using distance, traffic, equipment compatibility, hospital match, and fuel level.", "Hospital recommendations based on specialization, ICU and emergency bed availability, rating, and distance.", "Interactive ambulance, emergency, and hospital map markers with real-time ambulance monitoring.", "Dashboard polling for updated ambulance locations and analytics for emergency and fleet information.", "OSRM road-following routes with ambulance-to-emergency and emergency-to-hospital route legs."],
    contribution: ["Built the emergency dispatch dashboard with Next.js, React, TypeScript, Tailwind CSS, Leaflet, and Recharts.", "Implemented a rule-based triage engine that maps emergency descriptions to P1-P4 severity levels and medical specializations.", "Designed the weighted dispatch scoring model: distance 30%, traffic 25%, equipment compatibility 20%, hospital match 15%, and fuel level 10%.", "Implemented filtering of available ambulances, hospital suitability checks, candidate ranking, and estimated arrival information.", "Connected MongoDB and Mongoose data flows for ambulance locations and status updates through Next.js API routes.", "Integrated OSRM routing to visualize road-following response routes and route instructions.", "Created API workflows for ambulance tracking, dispatch analysis, dispatch confirmation, SOS requests, and hospital registration."],
    context: "The prototype uses rule-based intelligent triage as a dispatch decision-support system, not a trained machine-learning model or clinically validated medical diagnosis tool. Some ambulance, hospital, and emergency records are simulated demo data.",
    status: "Configurable",
    github: "",
    demo: "",
    visual: "emergency",
    featured: true
  },
  {
    id: "online-retail-shop",
    title: "Sunaina Kirana — Grocery Store Management System",
    categoryLabel: "FULL-STACK RETAIL MANAGEMENT",
    categories: ["web", "backend"],
    description: "A full-stack retail management application built to help a local kirana store manage billing, inventory, customer credit, gas-cylinder transactions, and daily business operations from a single dashboard.",
    problem: "A local grocery store needs one reliable place to manage stock, billing, customer udhaar, multi-currency balances, and gas-cylinder transactions instead of relying on disconnected manual records.",
    technologies: ["React", "React Router", "Axios", "Tailwind CSS", "Vite", "Node.js", "Express.js", "MongoDB", "Mongoose", "JWT", "bcrypt", "ExcelJS"],
    features: ["JWT-based authentication with protected frontend routes and backend APIs.", "Dashboard for stock, pending customers, INR/NPR balances, and bills created today.", "Product inventory with search, categories, units, stock status, thresholds, origin, and INR/NPR pricing.", "Customer-wise billing with paid/pending status, filters, separate currency totals, and unique bill IDs.", "Customer credit (udhaar) tracking and price history when product prices change.", "Gas-cylinder purchases and sales with stock validation.", "Excel inventory import/export and JSON backup/restore utilities."],
    contribution: ["Designed REST APIs for products, bills, customers, dashboard statistics, price history, backups, and gas-cylinder inventory.", "Added JWT and bcrypt authentication middleware to protect private API routes.", "Implemented separate INR and NPR calculations for products, bills, and customer balances.", "Added server-side billing and gas-cylinder inventory validation.", "Used MongoDB aggregation for cylinder purchases, sales, and remaining stock.", "Built Excel inventory import and JSON backup/restore utilities.", "Connected frontend application routes and billing, product, and gas-cylinder APIs with authenticated requests."],
    status: "Configurable",
    github: "",
    demo: "",
    screenshots: [],
    demoVideo: "",
    visual: "retail"
  },
  {
    id: "batch-printing",
    title: "SmartPrint — Print-Shop Management & Document Ordering",
    categoryLabel: "PRINT-SHOP OPERATIONS & DOCUMENT ORDERING",
    categories: ["web", "backend"],
    description: "A full-stack print-shop management app where customers upload PDFs, review document analysis and print-cost estimates, and track orders while shop owners manage orders and shop operations from a responsive dashboard.",
    problem: "Customers need a clear way to submit print-ready documents and understand pricing, while print shops need reliable tools to organize orders, customer history, printing preferences, and pickups.",
    technologies: ["React", "TypeScript", "Vite", "FastAPI", "Python", "MySQL", "Aiven", "Supabase Storage", "Vercel", "Render"],
    features: ["Upload PDF documents, review automated page analysis, choose print preferences, and see estimated pricing in INR.", "Classify color and black-and-white pages, detect blank and duplicate pages, and provide print recommendations through automated analysis.", "Manage order statuses, customer history, saved printing profiles, and reprints from the shop-owner dashboard.", "Track orders with customer tracking links, pickup PINs, and QR codes.", "Protect documents with private Supabase Storage, signed upload and download URLs, upload validation, and temporary-file cleanup.", "Use session-based authentication, login throttling, upload limits, and database migrations for backend protections."],
    contribution: ["Built SmartPrint, a full-stack print-shop management app with PDF analysis, customer order tracking, owner workflows, and private cloud storage.", "Connected the React and TypeScript frontend to a FastAPI and MySQL backend, with private document storage in Supabase.", "Implemented automated PDF analysis and customer and shop-owner order workflows."],
    context: "PDF analysis is automated and does not use generative AI. The frontend is deployed on Vercel, the FastAPI backend on Render, MySQL is hosted on Aiven, and Supabase Storage holds private files.",
    status: "Live",
    github: "",
    demo: "https://smart-print-alpha.vercel.app/",
    visual: "smartprint",
    screenshots: [{ src: "project-images/smartprint-homepage.webp", alt: "SmartPrint customer ordering page with PDF upload, page analysis, and print checkout." }]
  },
  {
    id: "campusly",
    title: "Campusly — Student Management Dashboard",
    categoryLabel: "STUDENT MANAGEMENT & ANALYTICS",
    categories: ["web", "backend"],
    description: "A responsive student-management platform for organizing student records, courses, academic progress, attendance, and fee balances in one workspace.",
    problem: "Administrators need a central place to manage student records and academic operations while keeping attendance, grades, fees, and student support information easy to review.",
    technologies: ["Python", "Flask", "SQLAlchemy", "JavaScript", "HTML", "CSS", "SQLite", "PostgreSQL", "Neon"],
    features: ["Student directory with add, edit, search, filters, and CSV import for up to 500 records.", "Course catalog and student 360 profiles with attendance, grades, balances, and achievement badges.", "Attendance tracking, assessment results, and fee balances with manually recorded payments.", "Analytics dashboard with enrollment, attendance, outstanding fees, recent activity, and support insights.", "CSV reports, print/PDF reports, and private Neon object storage with expiring download links.", "Administrator setup and sign-in with hashed passwords and CSRF protection.", "Realtime student-count updates through Neon Realtime."],
    contribution: ["Built the responsive student-management dashboard for student records, courses, attendance, grades, and fee tracking.", "Added analytics, CSV import/export, student profiles, administrator access, and report storage.", "Integrated Neon services for private report storage and realtime student-count updates."],
    context: "Fee payments are recorded manually; the application does not process payments.",
    status: "Live",
    github: "",
    demo: "https://campusly-eight-mauve.vercel.app/",
    visual: "campusly",
    screenshots: [{ src: "project-images/campusly-student-management.webp", alt: "Campusly student-management dashboard showing student, course, attendance, and fee overview cards." }]
  },
  {
    id: "studentmate",
    title: "StudentMate — Offline-First Academic Planner",
    categoryLabel: "ACADEMIC PLANNING & STUDENT PRODUCTIVITY",
    categories: ["web"],
    description: "A responsive academic planner for timetables, attendance, assessments, marking schemes, and semester performance, with offline-first browser storage and backup support.",
    problem: "Students often need separate tools to manage schedules, attendance, assessments, and grades, while grading rules vary between subjects and institutions.",
    technologies: ["React", "TypeScript", "Vite", "Dexie", "IndexedDB", "Recharts", "PDF.js", "Tesseract.js"],
    features: ["Organize classes, academic events, holidays, and deadlines in a timetable and calendar.", "Record attendance, review summaries, and see how many classes are needed to reach an attendance target.", "Create assessments with custom categories, maximum marks, dates, and results; configure total, average, best-of-N, or weighted marking per subject.", "Set component weightages, pass marks, and grade boundaries, then track semester results, CGPA, predictions, and target scenarios.", "Extract timetable and calendar details from PDFs or images, review them, and import when ready.", "Use the responsive dashboard in light or dark themes; export or restore locally stored records."],
    contribution: ["Built an academic workspace bringing timetable, calendar, attendance, assessments, and performance tracking together.", "Added per-subject marking scheme configuration and semester result, CGPA, prediction, and target scenario views.", "Implemented document extraction with a review step and browser-local data with backup and restore support."],
    context: "StudentMate stores records locally in the browser and works offline; data does not automatically sync between devices.",
    status: "Offline-first",
    github: "",
    demo: "https://studentmate-theta.vercel.app/",
    visual: "studentmate",
    featured: true,
    screenshots: [
      { src: "project-images/studentmate-dashboard.webp", alt: "StudentMate dashboard with academic workspace setup and semester performance overview." },
      { src: "project-images/studentmate-attendance.webp", alt: "StudentMate attendance page with date selection and controls for preparing sessions and recording attendance." },
      { src: "project-images/studentmate-performance.webp", alt: "StudentMate academic performance page showing CGPA, academic progress, and semester settings." }
    ]
  },
  {
    id: "elevix",
    title: "Elevix — Resume Analyzer & Career Intelligence",
    categoryLabel: "RESUME ANALYSIS & CAREER PLANNING",
    categories: ["web", "backend"],
    description: "A responsive career-planning tool that analyzes resumes with transparent, rule-based checks and offers practical guidance for job-search preparation.",
    problem: "Students and early-career candidates need clear feedback on resume structure, role alignment, and skill gaps, along with practical next steps for career preparation.",
    technologies: ["Python", "FastAPI", "JavaScript", "HTML", "CSS", "PDF/DOCX parsing", "ReportLab"],
    features: ["Analyze pasted resume text or upload PDF and DOCX files; review detected skills, strengths, and resume evidence.", "Use an ATS-style checklist, job-description matching, role recommendations, and a placement-readiness snapshot.", "Get a personalized 30/60/90-day learning roadmap and role-specific interview practice.", "Compare two resume versions and receive grounded bullet rewrites without invented achievements or metrics.", "Download PDF analysis reports and use the responsive dashboard with dark and light themes."],
    contribution: ["Built a responsive resume analysis and career-planning app using FastAPI and JavaScript.", "Implemented transparent rule-based resume checks, job-description matching, career guidance, and grounded resume bullet suggestions.", "Added resume comparison and downloadable PDF reports while avoiding persistent storage of uploaded resumes."],
    context: "Resume analysis is rule-based and does not require an external AI service or API key. Uploaded resumes are not persisted.",
    status: "Live",
    github: "",
    demo: "https://resume-analyzer-gamma-rouge.vercel.app/",
    visual: "elevix",
    screenshots: [{ src: "project-images/elevix-resume-analyzer.webp", alt: "Elevix resume-analysis dashboard with resume upload and evidence-based career insights." }]
  },
  {
    id: "mindspace",
    title: "MINDSPACE — Personal Productivity Workspace",
    categoryLabel: "PERSONAL PRODUCTIVITY & PLANNING",
    categories: ["web"],
    description: "A responsive productivity workspace for tasks, planning, focus sessions, habits, goals, and progress insights, designed to turn scattered thoughts into a more intentional daily routine.",
    problem: "Keeping tasks, notes, schedules, focus time, and goals in separate tools makes it harder to plan intentionally and understand progress over time.",
    technologies: ["React", "TypeScript", "Vite", "Supabase", "Recharts", "Framer Motion"],
    features: ["Manage tasks with priorities, statuses, subtasks, list and Kanban views, search, filters, and sorting.", "Plan tasks and deadlines with month, week, and day calendar views, time blocks, and rescheduling.", "Capture searchable, tagged, categorized, pinnable notes and turn them into tasks.", "Generate and adjust daily schedules using selected tasks, estimates, working hours, energy level, and break preferences.", "Track focus sessions, habits, goals, milestones, and weekly reflections.", "Review productivity trends from task completions, focus sessions, habits, and goals."],
    contribution: ["Built a responsive personal productivity app that brings task management, planning, focus sessions, habits, goals, and insights into one workspace.", "Implemented list and Kanban task views, calendar scheduling, Brain Dump notes, deterministic daily planning, and productivity tracking.", "Connected browser-stored tasks and schedules with Supabase-backed notes and productivity records."],
    context: "Daily schedules are generated using deterministic planning rules, not AI. Tasks and schedules use browser storage while notes and productivity records use Supabase.",
    status: "Live",
    github: "",
    demo: "https://personal-task-manager-five-pink.vercel.app/",
    visual: "mindspace",
    screenshots: [{ src: "project-images/mindspace-productivity.webp", alt: "MINDSPACE productivity dashboard with task progress, focus streaks, and weekly insights." }]
  }
];

const staticProjectScreenshots = new Map(projects.map((project) => [project.id, project.screenshots || []]));

const createProjectVisual = (visual, screenshots = [], screenshotIndex = 0) => {
  if (screenshots.length) {
    const screenshot = screenshots[screenshotIndex] ?? screenshots[0];
    return `<div class="project-preview project-preview--screenshot"><img src="${escapeHtml(screenshot.src)}" alt="${escapeHtml(screenshot.alt)}" loading="lazy" decoding="async"></div>`;
  }
  if (visual === "emergency") {
    return `<div class="project-preview project-preview--emergency" aria-hidden="true"><div class="map-grid"></div><span class="map-route"></span><span class="map-marker marker-ambulance">✚</span><span class="map-marker marker-hospital">+</span><span class="map-marker marker-hospital marker-hospital-two">+</span><div class="emergency-panel"><small>LIVE RESPONSE</small><strong>3 ACTIVE CASES</strong><i></i><i></i><i></i></div></div>`;
  }
  if (visual === "retail") {
    return `<div class="project-preview project-preview--retail" aria-hidden="true"><div class="store-header"><span>shop.</span><b>⌕</b><b>◌</b></div><div class="store-products"><i></i><i></i><i></i></div><div class="store-product-lines"><b></b><b></b><b></b></div></div>`;
  }
  return `<div class="project-preview project-preview--printing" aria-hidden="true"><div class="print-sidebar"><i></i><i></i><i></i></div><div class="print-content"><small>PRINT QUEUE</small><strong>DOCUMENT WORKFLOW</strong><div class="print-jobs"><i></i><i></i><i></i></div></div></div>`;
};

const createProjectLinks = (project, compact = false) => {
  const links = [];
  const github = safeExternalUrl(project.github);
  const demo = safeExternalUrl(project.demo);
  if (github) links.push(`<a class="project-link project-link--secondary" href="${escapeHtml(github)}" target="_blank" rel="noopener noreferrer">GitHub ↗</a>`);
  if (demo) links.push(`<a class="project-link project-link--secondary" href="${escapeHtml(demo)}" target="_blank" rel="noopener noreferrer">Live Demo ↗</a>`);
  return compact && links.length === 0 ? "" : links.join("");
};

const renderFeaturedProjects = () => {
  if (!homeFeaturedProjects) return;
  const selectedProjects = featuredProjectIds
    .map((id) => projects.find((project) => project.id === id))
    .filter(Boolean);
  homeFeaturedProjects.innerHTML = selectedProjects.map((project, index) => {
    const screenshotIndex = 0;
    const screenshots = project.screenshots ?? [];
    const previewScreenshots = screenshots.length
      ? [screenshots[screenshotIndex] ?? screenshots[0], ...screenshots.filter((_, screenshotPosition) => screenshotPosition !== screenshotIndex)].slice(0, 3)
      : [];
    const exhibitPreview = previewScreenshots.length
      ? `<div class="exhibit-screen">${previewScreenshots.map((screenshot, screenshotPosition) => `
          <div class="exhibit-monitor ${screenshotPosition === 0 ? "exhibit-monitor--primary" : `exhibit-monitor--detail exhibit-monitor--detail-${screenshotPosition}`}">
            <img src="${escapeHtml(screenshot.src)}" alt="${escapeHtml(screenshot.alt)}" loading="lazy" decoding="async">
          </div>
        `).join("")}</div>`
      : `<div class="exhibit-screen">${createProjectVisual(project.visual, project.screenshots, screenshotIndex)}</div>`;
    const highlights = project.features?.slice(0, 2) ?? [];
    const exhibitCaption = project.id === "batch-printing"
      ? "PRINT OPERATIONS / DOCUMENT ORDERING"
      : project.id === "elevix"
        ? "CAREER INTELLIGENCE / RESUME ANALYSIS"
        : project.categoryLabel;
    return `
      <article class="exhibit-project" data-exhibit-number="0${index + 1}">
        <div class="exhibit-visual">
          <div class="exhibit-visual-label"><span>INTERFACE STUDY</span><span>0${index + 1} / 02</span></div>
          ${exhibitPreview}
          <span class="exhibit-corner exhibit-corner--top" aria-hidden="true"></span>
          <span class="exhibit-corner exhibit-corner--bottom" aria-hidden="true"></span>
          <span class="exhibit-visual-caption">${escapeHtml(exhibitCaption)}</span>
        </div>
        <div class="exhibit-copy">
          <p class="project-type">${escapeHtml(project.categoryLabel)}</p>
          <p class="exhibit-index">SYSTEM / 0${index + 1}<span>—</span>PORTFOLIO EXHIBITION</p>
          <h3><a href="projects.html#${escapeHtml(project.id)}" data-scene-link>${escapeHtml(project.title)}</a></h3>
          <p class="exhibit-description">${escapeHtml(project.description)}</p>
          ${highlights.length ? `<ul class="exhibit-highlights">${highlights.map((highlight) => `<li>${escapeHtml(highlight)}</li>`).join("")}</ul>` : ""}
          <div class="tags">${project.technologies.slice(0, 5).map((technology) => `<span>${escapeHtml(technology)}</span>`).join("")}</div>
          <a class="exhibit-link" href="projects.html#${escapeHtml(project.id)}" data-scene-link>Explore project details <span aria-hidden="true">↗</span></a>
        </div>
      </article>
    `;
  }).join("");
};

const renderResumeProjects = () => {
  if (!resumeProjectList) return;
  resumeProjectList.innerHTML = projects.filter((project) => project.showInResume ?? project.status === "Live").map((project) => `
    <article class="resume-project">
      <div class="resume-project-heading"><h3>${escapeHtml(project.title)}</h3>${safeExternalUrl(project.demo) ? `<a href="${escapeHtml(safeExternalUrl(project.demo))}" target="_blank" rel="noopener noreferrer">Live project</a>` : ""}</div>
      <ul>${project.contribution.slice(0, 2).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
      <p class="resume-project-stack"><strong>Technologies:</strong> ${project.technologies.slice(0, 6).map(escapeHtml).join(", ")}</p>
    </article>
  `).join("");
};

let exhibitionState = {
  items: [],
  activeIndex: 0,
  autoplay: true,
  hovered: false,
  elapsed: 0,
  lastTick: 0,
  rafId: 0
};

const renderProjects = (filter = "all") => {
  if (!projectShowcase) return;
  const visibleProjects = projects.filter((project) => filter === "all" || project.categories.includes(filter));
  if (exhibitionState.rafId) {
    window.cancelAnimationFrame(exhibitionState.rafId);
    exhibitionState.rafId = 0;
  }
  if (!visibleProjects.length) {
    projectShowcase.innerHTML = `<div class="achievement-empty"><h3>No matching exhibits found.</h3><p>Try selecting another engineering category above.</p></div>`;
    return;
  }

  exhibitionState.items = visibleProjects;
  exhibitionState.activeIndex = 0;
  exhibitionState.elapsed = 0;

  const requestedSlug = new URLSearchParams(window.location.search).get("inspect");
  if (requestedSlug) {
    const matchIndex = visibleProjects.findIndex((item) => item.id === requestedSlug);
    if (matchIndex >= 0) exhibitionState.activeIndex = matchIndex;
  }

  const total = visibleProjects.length;
  projectShowcase.innerHTML = `
    <div class="bp-exhibit-toolbar">
      <p class="bp-section-kicker" style="margin:0;">HOLOGRAPHIC EXHIBITION HALL // ${String(total).padStart(2, "0")} SYSTEMS</p>
      <div class="bp-exhibit-controls">
        <button class="bp-exhibit-btn ${exhibitionState.autoplay ? "is-auto" : ""}" type="button" data-exhibit-auto>${exhibitionState.autoplay ? "● AUTO" : "❚❚ PAUSED"}</button>
        <button class="bp-exhibit-btn" type="button" data-exhibit-prev aria-label="Previous project">← PREV</button>
        <span class="bp-exhibit-counter" data-exhibit-counter>01 / ${String(total).padStart(2, "0")}</span>
        <button class="bp-exhibit-btn" type="button" data-exhibit-next aria-label="Next project">NEXT →</button>
      </div>
    </div>
    <div class="bp-exhibition-stage" data-exhibit-stage>
      <div class="bp-exhibit-progress-track"><div class="bp-exhibit-progress-bar" data-exhibit-progress></div></div>
      <div class="bp-exhibit-floor" aria-hidden="true"></div>
      <div class="bp-exhibit-track" data-exhibit-track>
        ${visibleProjects.map((project, index) => `
          <article class="bp-exhibit-slide" data-exhibit-index="${index}" data-project-id="${escapeHtml(project.id)}">
            <div class="bp-exhibit-meta">
              <span class="bp-exhibit-kicker">${escapeHtml(project.categoryLabel)}</span>
              <span class="bp-exhibit-badge">EXHIBIT ${String(index + 1).padStart(2, "0")}</span>
            </div>
            <div class="bp-exhibit-media">${createProjectVisual(project.visual, project.screenshots)}</div>
            <h3 class="bp-exhibit-title">${escapeHtml(project.title)}</h3>
            <p class="bp-exhibit-desc">${escapeHtml(project.description)}</p>
            <div class="bp-exhibit-foot">
              <div class="bp-exhibit-tags">${project.technologies.slice(0, 4).map((technology) => `<span>${escapeHtml(technology)}</span>`).join("")}</div>
              <span class="bp-exhibit-inspect">INSPECT BLUEPRINT ↗</span>
            </div>
          </article>
        `).join("")}
      </div>
      <div class="bp-exhibit-hint">AUTO-GLIDING · HOVER TO PAUSE · ← / → TO NAVIGATE · CLICK CENTER TO INSPECT</div>
    </div>
    <div class="bp-exhibit-rail" data-exhibit-rail>
      ${visibleProjects.map((project, index) => `
        <button class="bp-rail-pill" type="button" data-rail-index="${index}">${String(index + 1).padStart(2, "0")} ${escapeHtml(project.title.toUpperCase())}</button>
      `).join("")}
    </div>
  `;

  const stage = projectShowcase.querySelector("[data-exhibit-stage]");
  const slides = [...projectShowcase.querySelectorAll(".bp-exhibit-slide")];
  const pills = [...projectShowcase.querySelectorAll(".bp-rail-pill")];
  const counter = projectShowcase.querySelector("[data-exhibit-counter]");
  const progressBar = projectShowcase.querySelector("[data-exhibit-progress]");
  const autoButton = projectShowcase.querySelector("[data-exhibit-auto]");
  const prevButton = projectShowcase.querySelector("[data-exhibit-prev]");
  const nextButton = projectShowcase.querySelector("[data-exhibit-next]");
  const AUTOPLAY_MS = 2200;

  const resetProgress = () => {
    exhibitionState.elapsed = 0;
    if (progressBar) progressBar.style.width = "0%";
  };

  const updateStage = () => {
    const count = slides.length;
    const active = exhibitionState.activeIndex;
    if (counter) counter.textContent = `${String(active + 1).padStart(2, "0")} / ${String(count).padStart(2, "0")}`;
    slides.forEach((slide, index) => {
      let diff = index - active;
      if (count > 2) {
        if (diff > count / 2) diff -= count;
        if (diff < -count / 2) diff += count;
      }
      const abs = Math.abs(diff);
      slide.classList.toggle("is-center", abs === 0);
      if (abs > 2) {
        slide.style.opacity = "0";
        slide.style.pointerEvents = "none";
        slide.style.transform = `translate(-50%, -50%) translateX(${diff * 260}px) translateZ(-360px) scale(0.68)`;
        slide.style.zIndex = "1";
        return;
      }
      const tx = diff * 330;
      const tz = abs === 0 ? 0 : abs === 1 ? -190 : -340;
      const ry = diff * -24;
      const sc = abs === 0 ? 1 : abs === 1 ? 0.83 : 0.68;
      slide.style.transform = `translate(-50%, -50%) translateX(${tx}px) translateZ(${tz}px) rotateY(${ry}deg) scale(${sc})`;
      slide.style.opacity = abs === 0 ? "1" : abs === 1 ? "0.56" : "0.2";
      slide.style.filter = abs === 0 ? "blur(0px)" : abs === 1 ? "blur(1.2px)" : "blur(3px)";
      slide.style.zIndex = String(12 - abs);
      slide.style.pointerEvents = "auto";
    });
    pills.forEach((pill, index) => pill.classList.toggle("is-active", index === active));
  };

  const step = (delta, manual = false) => {
    if (slides.length <= 1) return;
    exhibitionState.activeIndex = (exhibitionState.activeIndex + delta + slides.length) % slides.length;
    updateStage();
    if (manual) resetProgress();
  };

  slides.forEach((slide, index) => {
    slide.addEventListener("click", () => {
      if (exhibitionState.activeIndex === index) {
        openProjectModal(visibleProjects[index].id, slide);
      } else {
        exhibitionState.activeIndex = index;
        updateStage();
        resetProgress();
      }
    });
  });

  pills.forEach((pill, index) => {
    pill.addEventListener("click", () => {
      exhibitionState.activeIndex = index;
      updateStage();
      resetProgress();
    });
  });

  prevButton?.addEventListener("click", () => step(-1, true));
  nextButton?.addEventListener("click", () => step(1, true));
  autoButton?.addEventListener("click", () => {
    exhibitionState.autoplay = !exhibitionState.autoplay;
    autoButton.textContent = exhibitionState.autoplay ? "● AUTO" : "❚❚ PAUSED";
    autoButton.classList.toggle("is-auto", exhibitionState.autoplay);
    if (!exhibitionState.autoplay) resetProgress();
  });

  stage?.addEventListener("pointerenter", () => { exhibitionState.hovered = true; });
  stage?.addEventListener("pointerleave", () => { exhibitionState.hovered = false; });

  let wheelLock = 0;
  stage?.addEventListener("wheel", (event) => {
    if (slides.length <= 1 || Date.now() - wheelLock < 420) return;
    if (Math.abs(event.deltaX) > 14 || (event.shiftKey && Math.abs(event.deltaY) > 14)) {
      event.preventDefault();
      wheelLock = Date.now();
      step((event.deltaX || event.deltaY) > 0 ? 1 : -1, true);
    }
  }, { passive: false });

  updateStage();

  exhibitionState.lastTick = performance.now();
  const tick = (now) => {
    const dt = Math.min(now - exhibitionState.lastTick, 100);
    exhibitionState.lastTick = now;
    const modalOpen = Boolean(projectModal && !projectModal.hidden);
    if (slides.length > 1 && exhibitionState.autoplay && !exhibitionState.hovered && !modalOpen && !document.hidden) {
      exhibitionState.elapsed += dt;
      if (progressBar) progressBar.style.width = `${Math.min(100, (exhibitionState.elapsed / AUTOPLAY_MS) * 100)}%`;
      if (exhibitionState.elapsed >= AUTOPLAY_MS) {
        exhibitionState.elapsed = 0;
        step(1, false);
      }
    }
    exhibitionState.rafId = window.requestAnimationFrame(tick);
  };
  exhibitionState.rafId = window.requestAnimationFrame(tick);

  if (requestedSlug && visibleProjects[exhibitionState.activeIndex]?.id === requestedSlug) {
    window.setTimeout(() => openProjectModal(requestedSlug, slides[exhibitionState.activeIndex]), 260);
  }
};

window.addEventListener("keydown", (event) => {
  if (!projectShowcase || !exhibitionState.items.length) return;
  if (projectModal && !projectModal.hidden) return;
  if (event.key === "ArrowRight") projectShowcase.querySelector("[data-exhibit-next]")?.click();
  if (event.key === "ArrowLeft") projectShowcase.querySelector("[data-exhibit-prev]")?.click();
});

const openProjectModal = (projectId, trigger) => {
  const project = projects.find((item) => item.id === projectId);
  if (!projectModal || !project) return;
  lastFocusedElement = trigger;
  projectModal.querySelector("#modal-project-category").textContent = project.categoryLabel;
  projectModal.querySelector("#modal-project-title").textContent = project.title;
  projectModal.querySelector("#modal-project-description").textContent = project.description;
  const screenshotContainer = projectModal.querySelector("#modal-project-screenshots");
  screenshotContainer.replaceChildren();
  (project.screenshots || []).forEach((screenshot) => {
    const figure = document.createElement("figure");
    const image = document.createElement("img");
    image.src = screenshot.src;
    image.alt = screenshot.alt;
    image.loading = "lazy";
    image.decoding = "async";
    figure.append(image);
    screenshotContainer.append(figure);
  });
  screenshotContainer.hidden = !(project.screenshots || []).length;
  projectModal.querySelector("#modal-project-tech").innerHTML = project.technologies.map((technology) => `<span>${escapeHtml(technology)}</span>`).join("");
  projectModal.querySelector("#modal-project-features").innerHTML = project.features.map((feature) => `<li>${escapeHtml(feature)}</li>`).join("");
  const problemElement = projectModal.querySelector("#modal-project-problem");
  const contributionElement = projectModal.querySelector("#modal-project-contribution");
  const contextElement = projectModal.querySelector("#modal-project-context-text");
  const contextLabel = projectModal.querySelector("#modal-project-context-label");
  problemElement.textContent = project.problem || "";
  contributionElement.innerHTML = (project.contribution || []).map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  contextElement.textContent = project.context || "";
  contextLabel.hidden = !project.context;
  contextElement.hidden = !project.context;
  problemElement.closest(".modal-project-context").hidden = !project.problem && !(project.contribution || []).length && !project.context;
  const modalStatus = projectModal.querySelector("#modal-project-status");
  modalStatus.textContent = project.status;
  modalStatus.className = "status-badge status-configurable";
  projectModal.querySelector("#modal-project-links").innerHTML = createProjectLinks(project);
  projectModal.hidden = false;
  document.body.classList.add("modal-open");
  window.requestAnimationFrame(() => {
    projectModal.classList.add("is-open");
  });
  projectModal.querySelector(".modal-close").focus();
};

const closeProjectModal = () => {
  if (!projectModal || projectModal.hidden) return;
  projectModal.classList.remove("is-open");
  document.body.classList.remove("modal-open");
  window.setTimeout(() => {
    if (!projectModal.classList.contains("is-open")) {
      projectModal.hidden = true;
      lastFocusedElement?.focus();
    }
  }, 300);
};

const renderProjectFilters = (categories) => {
  const container = document.querySelector(".project-filters");
  if (!container) return;
  const filters = [{ slug: "all", label: "All Projects" }, ...categories];
  container.replaceChildren(...filters.map((filter, index) => {
    const button = document.createElement("button");
    button.className = `project-filter${index === 0 ? " active" : ""}`;
    button.type = "button";
    button.dataset.projectFilter = filter.slug;
    button.setAttribute("aria-pressed", String(index === 0));
    button.textContent = filter.label;
    return button;
  }));
  projectFilters = [...container.querySelectorAll(".project-filter")];
  bindProjectFilters();
};

const renderSkillFilters = (categories) => {
  const container = document.querySelector(".skill-filters");
  if (!container) return;
  const filters = [{ slug: "all", label: "All" }, ...categories];
  container.replaceChildren(...filters.map((filter, index) => {
    const button = document.createElement("button");
    button.className = `filter-button${index === 0 ? " active" : ""}`;
    button.type = "button";
    button.dataset.filter = filter.slug;
    button.setAttribute("aria-pressed", String(index === 0));
    button.textContent = filter.name || filter.label;
    return button;
  }));
  filterButtons = [...container.querySelectorAll(".filter-button")];
  bindSkillFilters();
};

const bindProjectFilters = () => {
  projectFilters.forEach((button) => {
    button.addEventListener("click", () => {
      selectedProjectFilter = button.dataset.projectFilter;
      projectFilters.forEach((filterButton) => {
        const isActive = filterButton === button;
        filterButton.classList.toggle("active", isActive);
        filterButton.setAttribute("aria-pressed", String(isActive));
      });
      renderProjects(selectedProjectFilter);
    });
  });
};

const bindSkillFilters = () => {
  filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      selectedSkillFilter = button.dataset.filter;
      filterButtons.forEach((filterButton) => {
        const isActive = filterButton === button;
        filterButton.classList.toggle("active", isActive);
        filterButton.setAttribute("aria-pressed", String(isActive));
      });
      document.querySelectorAll(".skill-card").forEach((card) => {
        card.classList.toggle("is-hidden", selectedSkillFilter !== "all" && card.dataset.category !== selectedSkillFilter);
      });
    });
  });
};

const applySocialLinks = () => {
  for (const selector of [".footer-socials", ".opening-socials"]) {
    document.querySelectorAll(selector).forEach((container) => {
      container.replaceChildren();
      cmsSocialLinks.forEach((socialLink) => {
        const url = safeExternalUrl(socialLink.url);
        if (!url) return;
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.textContent = socialLink.label;
        if (socialLink.accessible_label) anchor.setAttribute("aria-label", socialLink.accessible_label);
        const arrow = document.createElement("span");
        arrow.setAttribute("aria-hidden", "true");
        arrow.textContent = " ↗";
        anchor.append(arrow);
        container.append(anchor);
      });
    });
  }
};

const applySectionSettings = (sections) => {
  const visibleByKey = new Map(sections.map((section) => [section.section_key, section.is_visible]));
  const pageTargets = {
    home: ["#home", "#digital-world"],
    about: ["#about"],
    skills: ["#skills"],
    projects: ["#projects", "#selected-work"],
    education: ["#journey"],
    contact: ["#contact"],
    certifications: [".achievements-block"],
    resume: [".resume-document"]
  };
  const destinationKeys = {
    identity: "about",
    engineering: "skills",
    projects: "projects",
    learning: "education",
    communication: "contact"
  };

  for (const [page, targets] of Object.entries(pageTargets)) {
    if (!visibleByKey.has(page)) continue;
    const isVisible = visibleByKey.get(page);
    targets.forEach((selector) => {
      const element = document.querySelector(selector);
      if (element) element.hidden = !isVisible;
    });
    document.querySelectorAll(`[data-page-link="${page}"]`).forEach((link) => {
      link.hidden = !isVisible;
    });
  }

  document.querySelectorAll("[data-world-destination]").forEach((link) => {
    const key = destinationKeys[link.dataset.worldDestination];
    if (key && visibleByKey.has(key)) link.closest(".destination-item").hidden = !visibleByKey.get(key);
  });
};

const applyThemeSettings = (theme) => {
  if (!theme) return;
  const rootStyle = document.documentElement.style;
  const bodyStyle = document.body.style;
  const setVariable = (name, value) => {
    rootStyle.setProperty(name, value);
    bodyStyle.setProperty(name, value);
  };
  const color = (key) => /^#[0-9a-f]{6}$/i.test(theme[key] || "") ? theme[key] : null;
  const toRgba = (hex, alpha) => {
    const channels = hex.match(/[0-9a-f]{2}/gi).map((value) => Number.parseInt(value, 16));
    return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${alpha})`;
  };
  const luminance = (hex) => hex.match(/[0-9a-f]{2}/gi)
    .map((value) => Number.parseInt(value, 16) / 255)
    .map((value) => value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    .reduce((total, value, index) => total + value * [0.2126, 0.7152, 0.0722][index], 0);
  const primaryBackground = color("primary_background_color");
  const primaryText = color("primary_text_color");
  const supportingText = color("secondary_text_color");
  const mutedText = color("muted_text_color");
  const accent = color("accent_color");
  const highlight = color("highlight_color");
  const border = color("border_color");
  const card = color("card_background_color");
  const button = color("button_background_color");
  const secondaryBackground = color("secondary_background_color");

  if (primaryBackground) {
    setVariable("--paper", primaryBackground);
    setVariable("--cd-burgundy", primaryBackground);
  }
  if (secondaryBackground) {
    setVariable("--secondary-paper", secondaryBackground);
    setVariable("--cd-navy", secondaryBackground);
  }
  if (primaryText) {
    setVariable("--ink", primaryText);
    setVariable("--text-main-heading", primaryText);
    setVariable("--text-section-heading", primaryText);
    setVariable("--cd-champagne", primaryText);
  }
  if (supportingText) {
    setVariable("--muted", supportingText);
    setVariable("--body-text", supportingText);
    setVariable("--text-body", supportingText);
    setVariable("--text-navigation", supportingText);
    setVariable("--cd-silver", supportingText);
  }
  if (mutedText) {
    setVariable("--muted-quiet", mutedText);
    setVariable("--text-supporting", mutedText);
    setVariable("--text-description", mutedText);
  }
  if (accent) {
    setVariable("--accent", accent);
    setVariable("--accent-soft", toRgba(accent, 0.1));
    setVariable("--cd-gold", accent);
  }
  if (highlight) {
    setVariable("--highlight", highlight);
    setVariable("--text-highlight", highlight);
    setVariable("--text-hover", highlight);
    setVariable("--cd-cyan", highlight);
    setVariable("--cd-coral", highlight);
  }
  if (border) {
    const intensity = Math.max(0, Math.min(1, Number(theme.border_intensity)));
    setVariable("--line", toRgba(border, Number.isFinite(intensity) ? intensity : 1));
    setVariable("--cd-copper", border);
  }
  if (card) {
    const alpha = theme.card_surface === "translucent" ? 0.88 : 1;
    setVariable("--card", toRgba(card, alpha));
    setVariable("--surface", card);
    setVariable("--cd-teal", card);
    setVariable("--cd-teal-surface", card);
  }
  if (button) {
    setVariable("--button-background", button);
    setVariable("--button-text", luminance(button) > 0.42 ? "#142238" : "#F4EDE4");
    setVariable("--cd-wine", button);
  }

  const fontStacks = {
    "Space Grotesk": '"Space Grotesk", sans-serif',
    Inter: '"Inter", sans-serif',
    "JetBrains Mono": '"JetBrains Mono", monospace'
  };
  if (fontStacks[theme.heading_font]) setVariable("--display", fontStacks[theme.heading_font]);
  if (fontStacks[theme.body_font]) setVariable("--sans", fontStacks[theme.body_font]);
  if (fontStacks[theme.accent_font]) setVariable("--mono", fontStacks[theme.accent_font]);
  if (Number.isInteger(Number(theme.card_radius_px))) {
    setVariable("--radius", `${Number(theme.card_radius_px)}px`);
  }
  if (Number.isInteger(Number(theme.section_spacing_px))) {
    setVariable("--cms-section-spacing", `${Number(theme.section_spacing_px)}px`);
  }
  document.documentElement.classList.add("cms-theme-active");
};

const applyPublishedContent = (content) => {
  const published = window.PortfolioContent.mapPublishedContent(content);
  const profile = published.profile;
  if (!profile || !published.homepage || !published.theme || !published.background) {
    throw new TypeError("Published portfolio content is missing required profile or visual settings.");
  }

  const fallbackIcons = new Map(portfolioData.skills.map((skill) => [skill.name, skill.iconClass]));
  const currentEducation = published.education.find((entry) => entry.is_current) || published.education[0];
  const graduationYear = currentEducation?.graduation_label?.match(/\b\d{4}\b/)?.[0]
    || currentEducation?.end_date?.slice(0, 4);
  const semester = currentEducation?.description?.match(/\b(?:first|second|third|fourth|fifth|sixth|seventh|eighth|\d+(?:st|nd|rd|th))\s+semester\b/i)?.[0];
  const socialValue = (label) => {
    const link = published.socialLinks.find((item) => item.label.toLowerCase() === label.toLowerCase());
    if (!link) return "";
    try {
      return decodeURIComponent(new URL(link.url).pathname.split("/").filter(Boolean).pop() || "");
    } catch {
      return "";
    }
  };
  const careerInterest = profile.professional_title?.match(/aspiring\s+(.+)$/i)?.[1];

  portfolioData.person = {
    ...portfolioData.person,
    name: profile.full_name,
    firstName: profile.full_name.trim().split(/\s+/)[0],
    email: profile.email || "",
    github: socialValue("GitHub"),
    linkedin: socialValue("LinkedIn"),
    leetcode: socialValue("LeetCode"),
    role: profile.professional_title
  };
  portfolioData.profile = {
    ...portfolioData.profile,
    aboutInterest: profile.about_interest,
    projectExperience: profile.project_experience,
    learningApproach: profile.learning_approach
  };
  if (currentEducation) {
    portfolioData.education = {
      ...portfolioData.education,
      institution: currentEducation.institution,
      degree: currentEducation.degree,
      branch: currentEducation.field_of_study,
      expectedGraduation: graduationYear || portfolioData.education.expectedGraduation,
      semester: semester || portfolioData.education.semester,
      careerInterest: careerInterest || portfolioData.education.careerInterest
    };
  }

  const skillIcons = new Map(portfolioData.skills.map((skill) => [skill.name, skill]));
  portfolioData.skills = published.skills.map((skill) => ({
    ...skill,
    iconClass: fallbackIcons.get(skill.name) || "",
    statusClass: skill.statusClass || skillIcons.get(skill.name)?.statusClass || "using"
  }));
  projects = published.projects.map((project) => ({
    ...project,
    screenshots: staticProjectScreenshots.get(project.id) || []
  }));
  featuredProjectIds = published.featuredProjectIds;
  cmsSocialLinks = published.socialLinks;
  homepageContent = published.homepage;
  resumeContent = published.resume;
  achievements = published.certifications.map((certification) => ({
    type: certification.issuer,
    title: certification.name,
    description: certification.description
  }));
  hasPublishedContent = true;

  const landingTitle = document.querySelector("#hero-title");
  if (landingTitle) {
    const titleLines = landingTitle.querySelectorAll("[data-title-line]");
    const heroTitle = homepageContent.hero_title.trim();
    const words = heroTitle.split(/\s+/);
    const firstLine = words.length > 1 ? words.slice(0, -1).join(" ") : words[0];
    const lastLine = words.length > 1 ? words.at(-1) : "";
    if (titleLines[0]) titleLines[0].textContent = firstLine;
    if (titleLines[1]) {
      titleLines[1].textContent = lastLine;
      titleLines[1].hidden = !lastLine;
    }
    landingTitle.setAttribute("aria-label", heroTitle);
  }

  selectedProjectFilter = "all";
  selectedSkillFilter = "all";
  renderProjectFilters(published.projectCategories.map(({ slug, label }) => ({ slug, label })));
  renderSkillFilters(published.skillCategories);
  renderFeaturedProjects();
  renderPortfolioFields();
  renderSkillCards();
  renderTechnologyMarquee();
  renderResumeSkills();
  renderResumeProjects();
  renderProjects(selectedProjectFilter);
  renderAchievements();
  renderLearningMilestones(published.learningMilestones);
  applySocialLinks();
  applySectionSettings(published.sections);
  applyThemeSettings(published.theme);
  window.PORTFOLIO_BACKGROUND_SETTINGS = published.background;
  document.dispatchEvent(new CustomEvent("portfolio:settings-updated", {
    detail: { background: published.background }
  }));
};

const loadPublishedContent = async () => {
  const previewMode = window.PORTFOLIO_PREVIEW_MODE === true;
  const previewApiPath = window.PORTFOLIO_CMS_PREVIEW_API_PATH;
  const configuredOrigin = window.PORTFOLIO_CMS_API_ORIGIN;
  if (!previewMode && (typeof configuredOrigin !== "string" || !configuredOrigin.trim())) return;

  try {
    let endpoint;
    let credentials;
    let mode;
    if (previewMode) {
      if (
        typeof previewApiPath !== "string" ||
        !/^\/api\/v1\/admin\/releases\/[0-9a-f-]{36}\/preview-content$/i.test(previewApiPath)
      ) {
        throw new TypeError("The authenticated draft preview endpoint is invalid.");
      }
      endpoint = previewApiPath;
      credentials = "include";
      mode = "same-origin";
    } else {
      const apiOrigin = new URL(configuredOrigin);
      const localHttp = apiOrigin.protocol === "http:" &&
        ["localhost", "127.0.0.1", "::1"].includes(apiOrigin.hostname);
      if (
        (!localHttp && apiOrigin.protocol !== "https:") ||
        apiOrigin.username ||
        apiOrigin.password ||
        apiOrigin.pathname !== "/" ||
        apiOrigin.search ||
        apiOrigin.hash
      ) {
        throw new TypeError("The CMS API origin must be an HTTPS origin (HTTP is allowed only on loopback).");
      }
      endpoint = new URL("/api/v1/public/content", apiOrigin.origin);
      credentials = "omit";
      mode = "cors";
    }

    const response = await fetch(endpoint, {
      headers: { Accept: "application/json" },
      credentials,
      mode
    });
    if (!response.ok) throw new Error(`The CMS returned HTTP ${response.status}.`);
    const payload = await response.json();
    applyPublishedContent(payload?.content);
  } catch (error) {
    if (previewMode) {
      const message = document.createElement("main");
      message.setAttribute("role", "alert");
      message.textContent = "Draft preview unavailable. Sign in again and reopen the preview from the CMS.";
      document.body.replaceChildren(message);
      return;
    }
    console.warn("Published portfolio content could not be loaded; bundled content remains active.", error.message);
  }
};

renderFeaturedProjects();
renderPortfolioFields();
renderSkillCards();
renderTechnologyMarquee();
renderResumeSkills();
renderResumeProjects();
renderProjects();
renderAchievements();

bindProjectFilters();

modalCloseButtons.forEach((button) => button.addEventListener("click", closeProjectModal));
document.addEventListener("keydown", (event) => {
  if (!projectModal || projectModal.hidden) return;
  if (event.key === "Escape") {
    closeProjectModal();
    return;
  }
  if (event.key !== "Tab") return;
  const focusableElements = projectModal.querySelectorAll(modalFocusableSelector);
  if (!focusableElements.length) return;
  const firstElement = focusableElements[0];
  const lastElement = focusableElements[focusableElements.length - 1];
  if (event.shiftKey && document.activeElement === firstElement) {
    event.preventDefault();
    lastElement.focus();
  } else if (!event.shiftKey && document.activeElement === lastElement) {
    event.preventDefault();
    firstElement.focus();
  }
});

const closeMobileNavigation = () => {
  navLinks?.classList.remove("open");
  menuToggle?.setAttribute("aria-expanded", "false");
  menuToggle?.setAttribute("aria-label", "Open navigation menu");
};

menuToggle?.addEventListener("click", () => {
  const isOpen = navLinks?.classList.toggle("open") ?? false;
  menuToggle.setAttribute("aria-expanded", String(isOpen));
  menuToggle.setAttribute("aria-label", isOpen ? "Close navigation menu" : "Open navigation menu");
});

navLinks?.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", closeMobileNavigation);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && navLinks?.classList.contains("open")) {
    closeMobileNavigation();
    menuToggle?.focus();
  }
});

const updateNavigation = () => {
  header?.classList.toggle("is-scrolled", window.scrollY > 18);
  backToTop?.classList.toggle("is-visible", window.scrollY > 520);
};

window.addEventListener("scroll", updateNavigation, { passive: true });
window.addEventListener("resize", () => {
  if (window.innerWidth > 700) closeMobileNavigation();
  updateNavigation();
});
updateNavigation();

backToTop?.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
});
bindSkillFilters();

const contactForm = document.querySelector("#contact-form");
const formStatus = document.querySelector("#form-status");
const emailAppButton = document.querySelector("#open-email-app");
const copyrightYear = document.querySelector("#copyright-year");

if (copyrightYear) copyrightYear.textContent = String(new Date().getFullYear());

document.querySelector("#print-resume")?.addEventListener("click", () => window.print());

const contactFields = [
  { input: "contact-name", error: "contact-name-error", maxLength: 120, message: "Please enter your name." },
  { input: "contact-email", error: "contact-email-error", maxLength: 254, message: "Please enter a valid email address." },
  { input: "contact-subject", error: "contact-subject-error", maxLength: 160, message: "Please enter a subject." },
  { input: "contact-message", error: "contact-message-error", maxLength: 5000, message: "Please enter a message." }
];

const validateContactField = (field) => {
  const input = document.querySelector(`#${field.input}`);
  const error = document.querySelector(`#${field.error}`);
  const wrapper = input?.closest(".form-field");
  if (!input || !error || !wrapper) return false;
  let message = "";
  if (!input.value.trim()) message = field.message;
  else if (input.type === "email" && !input.validity.valid) message = field.message;
  else if (input.value.length > field.maxLength) message = `Please keep this under ${field.maxLength} characters.`;
  error.textContent = message;
  wrapper.classList.toggle("has-error", Boolean(message));
  input.setAttribute("aria-invalid", String(Boolean(message)));
  return !message;
};

contactFields.forEach((field) => {
  document.querySelector(`#${field.input}`)?.addEventListener("input", () => {
    validateContactField(field);
    if (formStatus) {
      formStatus.textContent = "";
      formStatus.classList.remove("is-error");
    }
  });
});

contactForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (window.PORTFOLIO_PREVIEW_MODE) {
    if (formStatus) formStatus.textContent = "Sending messages is disabled in draft preview.";
    return;
  }
  const isValid = contactFields.map(validateContactField).every(Boolean);
  if (!isValid) {
    if (formStatus) {
      formStatus.textContent = "Please review the highlighted fields.";
      formStatus.classList.add("is-error");
    }
    return;
  }
  const submitButton = contactForm.querySelector(".form-submit");
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.setAttribute("aria-busy", "true");
  }
  if (formStatus) {
    formStatus.textContent = "Sending your message...";
    formStatus.classList.remove("is-error");
  }
  if (emailAppButton) emailAppButton.hidden = true;

  try {
    const response = await fetch(contactForm.action, {
      method: "POST",
      body: new FormData(contactForm),
      headers: { Accept: "application/json" }
    });
    if (!response.ok) throw new Error(`Form submission failed with status ${response.status}.`);
    contactForm.reset();
    if (formStatus) formStatus.textContent = "Thanks for reaching out! Your message was sent successfully.";
  } catch (error) {
    console.error("Contact form submission failed:", error);
    if (formStatus) {
      formStatus.textContent = "Your message could not be sent right now. Please try again or email me directly.";
      formStatus.classList.add("is-error");
    }
    if (emailAppButton) emailAppButton.hidden = false;
  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.removeAttribute("aria-busy");
    }
  }
});

emailAppButton?.addEventListener("click", () => {
  if (window.PORTFOLIO_PREVIEW_MODE) return;
  const name = document.querySelector("#contact-name")?.value.trim() ?? "";
  const email = document.querySelector("#contact-email")?.value.trim() ?? "";
  const subject = document.querySelector("#contact-subject")?.value.trim() ?? "";
  const message = document.querySelector("#contact-message")?.value.trim() ?? "";
  const body = `Name: ${name}\nEmail: ${email}\n\n${message}`;
  const recipient = portfolioData.person.email;
  if (!recipient) return;
  window.location.href = `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
});

const digitalWorld = document.querySelector("#digital-world");
const worldTitle = document.querySelector("#world-title");
const routeTransition = document.querySelector("#scene-transition");
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let activeSceneTransition = false;
let experienceTransitionTimer = 0;
let experienceScrollFrame = 0;
let sceneNavigationTimer = 0;
let sceneAnimationListener = null;
const destinationTransitionDuration = 480;

const clearPendingSceneNavigation = () => {
  if (sceneNavigationTimer) window.clearTimeout(sceneNavigationTimer);
  sceneNavigationTimer = 0;
  if (routeTransition && sceneAnimationListener) {
    routeTransition.removeEventListener("animationend", sceneAnimationListener);
  }
  sceneAnimationListener = null;
};

window.addEventListener("pagehide", () => {
  clearPendingSceneNavigation();
  if (experienceTransitionTimer) window.clearTimeout(experienceTransitionTimer);
  if (experienceScrollFrame) window.cancelAnimationFrame(experienceScrollFrame);
  experienceTransitionTimer = 0;
  experienceScrollFrame = 0;
});

window.addEventListener("pageshow", (event) => {
  if (!event.persisted || !routeTransition) return;

  const transitionWasActive = activeSceneTransition ||
    routeTransition.classList.contains("is-active") ||
    routeTransition.classList.contains("is-opening-active") ||
    routeTransition.classList.contains("is-destination-active");
  clearPendingSceneNavigation();
  activeSceneTransition = false;
  routeTransition.classList.remove("is-active", "is-opening-active", "is-destination-active");
  document.querySelectorAll(".destination-item.is-selected").forEach((item) => {
    item.classList.remove("is-selected");
  });
  if (transitionWasActive) {
    document.dispatchEvent(new CustomEvent("portfolio:transition-end"));
  }
});

const landingTitle = document.querySelector("#hero-title");
if (landingTitle && !prefersReducedMotion.matches) {
  let letterIndex = 0;
  landingTitle.querySelectorAll("[data-title-line]").forEach((line, lineIndex) => {
    if (lineIndex > 0) letterIndex += 1;
    const characters = document.createDocumentFragment();
    for (const character of line.textContent ?? "") {
      if (character === " ") {
        characters.appendChild(document.createTextNode(character));
        letterIndex += 1;
        continue;
      }

      const letter = document.createElement("span");
      letter.className = "opening-title-letter";
      letter.textContent = character;
      letter.style.setProperty("--title-delay", `${260 + letterIndex * 54}ms`);
      characters.appendChild(letter);
      letterIndex += 1;
    }
    line.replaceChildren(characters);
  });
}

document.querySelectorAll("[data-enter-experience]").forEach((link) => {
  link.addEventListener("click", (event) => {
    if (
      !digitalWorld ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) return;

    if (link.classList.contains("opening-skip")) {
      if (activeSceneTransition && !experienceTransitionTimer) {
        event.preventDefault();
        return;
      }
      event.preventDefault();
      if (routeTransition?.classList.contains("is-opening-active")) {
        routeTransition.classList.remove("is-opening-active");
        document.dispatchEvent(new CustomEvent("portfolio:transition-end"));
      }
      if (experienceTransitionTimer) window.clearTimeout(experienceTransitionTimer);
      if (experienceScrollFrame) window.cancelAnimationFrame(experienceScrollFrame);
      experienceTransitionTimer = 0;
      experienceScrollFrame = 0;
      activeSceneTransition = false;
      const target = window.scrollY + digitalWorld.getBoundingClientRect().top;
      window.history.replaceState(null, "", "#digital-world");
      const previousScrollBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, target);
      document.documentElement.style.scrollBehavior = previousScrollBehavior;
      worldTitle?.focus({ preventScroll: true });
      return;
    }

    if (activeSceneTransition || routeTransition?.classList.contains("is-opening-active")) {
      event.preventDefault();
      return;
    }

    event.preventDefault();
    digitalWorld.classList.add("is-entered");
    if (prefersReducedMotion.matches) {
      digitalWorld.scrollIntoView({ behavior: "auto", block: "start" });
      worldTitle?.focus({ preventScroll: true });
      return;
    }

    activeSceneTransition = true;
    const originX = window.innerWidth * 0.68;
    const originY = window.innerHeight * 0.52;
    routeTransition?.classList.add("is-opening-active");
    document.dispatchEvent(new CustomEvent("portfolio:transition-start", {
      detail: { kind: "awakening", originX, originY, duration: 920 }
    }));
    experienceScrollFrame = window.requestAnimationFrame(() => {
      experienceScrollFrame = 0;
      digitalWorld.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    experienceTransitionTimer = window.setTimeout(() => {
      routeTransition?.classList.remove("is-opening-active");
      document.dispatchEvent(new CustomEvent("portfolio:transition-end"));
      activeSceneTransition = false;
      experienceTransitionTimer = 0;
      worldTitle?.focus({ preventScroll: true });
    }, 980);
  });
});

if (digitalWorld && "IntersectionObserver" in window) {
  const worldRevealObserver = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      digitalWorld.classList.add("is-visible");
      worldRevealObserver.disconnect();
    }
  }, { threshold: 0.12 });
  worldRevealObserver.observe(digitalWorld);
} else {
  digitalWorld?.classList.add("is-visible");
}

document.querySelectorAll("[data-scene-link]").forEach((link) => {
  link.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || prefersReducedMotion.matches) return;
    if (activeSceneTransition || routeTransition?.classList.contains("is-active")) {
      event.preventDefault();
      return;
    }

    event.preventDefault();
    activeSceneTransition = true;
    const destinationId = link.dataset.worldDestination;
    let transitionDuration = routeTransition ? 280 : 0;
    if (destinationId && routeTransition) {
      transitionDuration = destinationTransitionDuration;
      const item = link.closest(".destination-item");
      const bounds = link.getBoundingClientRect();
      const originX = bounds.left + bounds.width / 2;
      const originY = bounds.top + bounds.height / 2;
      const halo = item ? getComputedStyle(item).getPropertyValue("--destination-halo").trim() : "";
      routeTransition.style.setProperty("--route-origin-x", `${originX}px`);
      routeTransition.style.setProperty("--route-origin-y", `${originY}px`);
      if (halo) routeTransition.style.setProperty("--route-halo", halo);
      item?.classList.add("is-selected");
      routeTransition.classList.add("is-destination-active");
      document.dispatchEvent(new CustomEvent("portfolio:transition-start", {
        detail: { kind: "portal", originX, originY, duration: transitionDuration }
      }));
      document.dispatchEvent(new CustomEvent("portfolio:destination-select", { detail: { id: destinationId } }));
    }

    routeTransition?.classList.add("is-active");
    let navigationStarted = false;
    const navigate = () => {
      if (navigationStarted) return;
      navigationStarted = true;
      clearPendingSceneNavigation();
      window.location.assign(link.href);
    };
    const finishOnAnimation = (event) => {
      if (event.target === routeTransition && event.animationName === "destination-portal-expand") navigate();
    };
    if (routeTransition && destinationId) {
      sceneAnimationListener = finishOnAnimation;
      routeTransition.addEventListener("animationend", sceneAnimationListener);
    }
    sceneNavigationTimer = window.setTimeout(navigate, transitionDuration + (routeTransition && destinationId ? 80 : 0));
  });
});

if (digitalWorld) {
  document.addEventListener("visibilitychange", () => {
    document.body.classList.toggle("page-is-hidden", document.hidden);
  });
}

const cinematicProgress = document.querySelector(".cinematic-progress > span");
if (cinematicProgress) {
  let progressFrame = 0;
  const updateProgress = () => {
    const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
    const progress = scrollableHeight > 0 ? window.scrollY / scrollableHeight : 0;
    cinematicProgress.style.transform = `scaleX(${Math.min(1, Math.max(0, progress))})`;
    progressFrame = 0;
  };
  const scheduleProgressUpdate = () => {
    if (!progressFrame) progressFrame = window.requestAnimationFrame(updateProgress);
  };
  window.addEventListener("scroll", scheduleProgressUpdate, { passive: true });
  window.addEventListener("resize", scheduleProgressUpdate, { passive: true });
  scheduleProgressUpdate();
}

void loadPublishedContent();

// ==================== LIVE 3D PRODUCTION REQUEST TRACE ====================
const initLiveRequestTrace = () => {
  const traceBtn = document.getElementById("trace-live-btn");
  const statusEl = document.getElementById("trace-status");
  const pingEl = document.getElementById("trace-ping");
  if (!traceBtn) return;

  const runTrace = async () => {
    const apiOrigin = (window.PORTFOLIO_CMS_API_ORIGIN || "").replace(/\/+$/, "");
    if (statusEl) statusEl.textContent = "TRACING...";
    window.PortfolioPipeline?.triggerLiveTrace("TRACING...", true);
    const started = performance.now();
    try {
      const targetUrl = apiOrigin ? `${apiOrigin}/api/v1/public/content` : "";
      if (!targetUrl) throw new Error("NO_ORIGIN");
      const response = await fetch(targetUrl, { method: "GET", headers: { Accept: "application/json" } });
      const elapsed = Math.max(8, Math.round(performance.now() - started));
      const ok = response.ok || response.status === 404;
      if (statusEl) statusEl.textContent = response.ok ? "200 OK · NEON LIVE" : response.status === 404 ? "NEON LIVE · DRAFT" : `HTTP ${response.status}`;
      if (pingEl) pingEl.textContent = `${elapsed}ms`;
      window.PortfolioPipeline?.triggerLiveTrace(`${elapsed}ms`, ok);
    } catch {
      const elapsed = Math.max(12, Math.round(performance.now() - started));
      if (statusEl) statusEl.textContent = "EDGE CACHED";
      if (pingEl) pingEl.textContent = `${elapsed}ms`;
      window.PortfolioPipeline?.triggerLiveTrace(`${elapsed}ms`, false);
    }
  };

  traceBtn.addEventListener("click", () => { void runTrace(); });
};

// ==================== CINEMATIC PAGE-TO-PAGE SCANLINE TRANSITIONS ====================
const initBlueprintPageTransitions = () => {
  if (document.body.classList.contains("resume-page")) return;

  const curtain = document.createElement("div");
  curtain.className = "bp-transition-curtain";
  curtain.setAttribute("aria-hidden", "true");
  curtain.innerHTML = `<div class="bp-transition-scanline"></div><div class="bp-transition-label">ROUTE // LOADING</div>`;
  document.body.append(curtain);
  const label = curtain.querySelector(".bp-transition-label");
  let isNavigating = false;
  let navTimer = 0;

  const resetTransition = () => {
    isNavigating = false;
    if (navTimer) {
      window.clearTimeout(navTimer);
      navTimer = 0;
    }
    curtain.classList.remove("is-active");
    document.body.classList.remove("bp-page-exiting", "bp-page-entering");
  };

  window.addEventListener("pageshow", resetTransition);
  window.addEventListener("pagehide", () => {
    if (navTimer) {
      window.clearTimeout(navTimer);
      navTimer = 0;
    }
  });

  document.addEventListener("click", (event) => {
    if (prefersReducedMotion.matches || isNavigating || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest("a[href]");
    if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
    const rawHref = link.getAttribute("href") || "";
    if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) return;

    let url;
    try {
      url = new URL(link.href, window.location.href);
    } catch {
      return;
    }
    if (url.origin !== window.location.origin) return;
    if (url.pathname === window.location.pathname && url.search === window.location.search) return;

    event.preventDefault();
    isNavigating = true;
    navLinks?.classList.remove("open");
    menuToggle?.setAttribute("aria-expanded", "false");

    const routeName = url.pathname.replace(/^\/+|\/+$/g, "").replace(/\.html$/i, "").toUpperCase() || "OVERVIEW";
    if (label) label.textContent = `ROUTE // /${routeName}`;
    document.body.classList.add("bp-page-exiting");
    curtain.classList.add("is-active");
    navTimer = window.setTimeout(() => {
      window.location.assign(url.href);
    }, 210);
  });
};

initLiveRequestTrace();
initBlueprintPageTransitions();

// ==================== CINEMATIC HOMEPAGE LANDING SEQUENCE ====================
const initHomeCinematicLanding = () => {
  if (document.body.dataset.page !== "home" || prefersReducedMotion.matches) return;
  document.body.classList.add("bp-cinema-init");
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      document.body.classList.remove("bp-cinema-init");
      document.body.classList.add("bp-cinema-run");
      window.setTimeout(() => {
        window.PortfolioPipeline?.triggerLiveTrace("EDGE READY", true);
      }, 780);
    });
  });
};
initHomeCinematicLanding();
