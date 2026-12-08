const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const http = require("node:http");
const test = require("node:test");
const argon2 = require("argon2");
const { Pool } = require("pg");

require("dotenv").config();
const runtimeUrl = process.env.PG_CMS_TEST_URL;
const adminUrl = process.env.PG_CMS_TEST_ADMIN_URL;
const integrationRequested = Boolean(runtimeUrl || adminUrl);
const TEST_DATABASE = "portfolio_cms_test";
const TEST_ORIGIN = "http://127.0.0.1:3000";

const assertDisposableTestUrl = (value, role) => {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("PostgreSQL integration URLs must be valid PostgreSQL connection URLs.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const localHost = ["localhost", "127.0.0.1", "::1"].includes(host);
  assert.equal(["postgres:", "postgresql:"].includes(url.protocol), true);
  assert.equal(localHost, true, "Integration tests are restricted to loopback PostgreSQL.");
  assert.equal(url.pathname.slice(1), TEST_DATABASE, "Integration tests require portfolio_cms_test.");
  assert.equal(url.username, role, `Integration tests require the ${role} role.`);
  assert.equal(url.searchParams.get("sslmode"), "disable");
  assert.equal(url.hostname.includes("neon.tech"), false);
  return { host, port: Number(url.port || 5432) };
};

const releaseContent = () => ({
  profile: {
    full_name: "Integration Test",
    professional_title: "Test profile",
    email: null,
    phone: null,
    location: "",
    biography: "",
    about_interest: "",
    project_experience: "",
    learning_approach: "",
    resume_url: null
  },
  homepage: {
    hero_eyebrow: "",
    hero_title: "Integration Test",
    hero_subtitle: "",
    hero_intro: "",
    primary_cta_label: "",
    secondary_cta_label: "",
    trajectory_title: "",
    trajectory_intro: "",
    projects_title: "",
    projects_intro: ""
  },
  resume: { summary: "", show_contact: true },
  sections: [],
  projects: [],
  projectCategories: [],
  projectCategoryAssignments: [],
  technologies: [],
  projectTechnologies: [],
  projectContentItems: [],
  featuredProjects: [],
  skillCategories: [],
  skills: [],
  education: [],
  experience: [],
  certifications: [],
  learningMilestones: [],
  socialLinks: [],
  theme: {
    primary_background_color: "#000000",
    secondary_background_color: "#111111",
    primary_text_color: "#ffffff",
    secondary_text_color: "#eeeeee",
    muted_text_color: "#aaaaaa",
    accent_color: "#ff0000",
    highlight_color: "#00ff00",
    border_color: "#333333",
    card_background_color: "#222222",
    button_background_color: "#333333",
    heading_font: "Inter",
    body_font: "Inter",
    accent_font: "JetBrains Mono",
    card_radius_px: 12,
    border_intensity: 0.25,
    card_surface: "solid",
    section_spacing_px: 64
  },
  background: {
    particle_count_desktop: 240,
    particle_count_mobile: 80,
    particle_speed_multiplier: 1,
    connection_distance_multiplier: 1,
    glow_intensity: 0.5,
    parallax_strength: 0.25,
    background_opacity: 0.8,
    palette_key: "chromatic-dimension"
  }
});

test("PostgreSQL CMS routes work against a disposable PostgreSQL 18 database", {
  skip: integrationRequested ? false : "Set PG_CMS_TEST_URL and PG_CMS_TEST_ADMIN_URL to a disposable local PostgreSQL 18 database."
}, async (t) => {
  assert.equal(Boolean(runtimeUrl && adminUrl), true,
    "Set both PG_CMS_TEST_URL and PG_CMS_TEST_ADMIN_URL; the integration test does not connect with only one URL.");
  const runtimeIdentity = assertDisposableTestUrl(runtimeUrl, "portfolio_app");
  const adminIdentity = assertDisposableTestUrl(adminUrl, "portfolio_migrator");
  assert.deepEqual(runtimeIdentity, adminIdentity);

  process.env.NODE_ENV = "test";
  process.env.CMS_DATABASE_DRIVER = "postgres";
  process.env.PG_CMS_TEST_DATABASE = TEST_DATABASE;
  process.env.PG_RUNTIME_URL = runtimeUrl;
  process.env.CORS_ORIGINS = TEST_ORIGIN;
  process.env.PUBLIC_CONTENT_ORIGINS = "http://127.0.0.1:5500";

  const adminPool = new Pool({ connectionString: adminUrl, ssl: false, max: 1 });
  let appPool;
  let server;
  const adminId = crypto.randomUUID();
  const releaseIds = [];
  const email = `cms-test-${crypto.randomUUID()}@example.test`;
  const password = `Test-${crypto.randomBytes(24).toString("base64url")}`;
  let sessionCookie;
  let fixturesCreated = false;
  let closeCmsPool;

  t.after(async () => {
    if (server?.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    }
    await closeCmsPool?.();
    await adminPool.end();
  });

  try {
    const identity = await adminPool.query(
      `SELECT current_database() AS database_name, current_user AS role_name,
              current_setting('server_version_num') AS version_num`
    );
    assert.equal(identity.rows[0].database_name, TEST_DATABASE);
    assert.equal(identity.rows[0].role_name, "portfolio_migrator");
    assert.equal(Number(identity.rows[0].version_num) >= 180000, true);
    assert.equal(Number(identity.rows[0].version_num) < 190000, true);

    const counts = await adminPool.query(
      `SELECT
         (SELECT count(*) FROM admins) AS admins,
         (SELECT count(*) FROM content_releases) AS releases,
         (SELECT count(*) FROM admin_sessions) AS sessions,
         (SELECT count(*) FROM publication_history) AS publications,
         (SELECT count(*) FROM admin_audit_log) AS audit_rows`
    );
    assert.deepEqual(Object.values(counts.rows[0]), ["0", "0", "0", "0", "0"],
      "The disposable test database must be empty before the test runs.");
    fixturesCreated = true;

    const app = require("../src/app");
    const { getPool } = require("../src/db/cms-store");
    closeCmsPool = require("../src/db/cms-store").closePool;
    appPool = getPool();
    const [privileges] = await appPool.execute(
      `SELECT
         has_schema_privilege(current_user, 'public', 'CREATE') AS schema_create,
         has_table_privilege(current_user, 'public.admin_audit_log', 'INSERT') AS audit_insert,
         has_table_privilege(current_user, 'public.admin_audit_log', 'SELECT') AS audit_select,
         has_table_privilege(current_user, 'public.admin_audit_log', 'UPDATE') AS audit_update,
         has_table_privilege(current_user, 'public.admin_audit_log', 'DELETE') AS audit_delete,
         has_table_privilege(current_user, 'public.publication_history', 'INSERT') AS publication_insert,
         has_table_privilege(current_user, 'public.publication_history', 'SELECT') AS publication_select,
         has_table_privilege(current_user, 'public.publication_history', 'UPDATE') AS publication_update,
         has_table_privilege(current_user, 'public.publication_history', 'DELETE') AS publication_delete,
         has_table_privilege(current_user, 'public.content_revision_history', 'SELECT') AS revision_select,
         has_table_privilege(current_user, 'public.content_revision_history', 'INSERT') AS revision_insert,
         has_table_privilege(current_user, 'public.content_revision_history', 'UPDATE') AS revision_update,
         has_table_privilege(current_user, 'public.content_revision_history', 'DELETE') AS revision_delete,
         has_table_privilege(current_user, 'public.profiles', 'DELETE') AS content_delete,
         has_table_privilege(current_user, 'public.profiles', 'UPDATE') AS content_update,
         has_table_privilege(current_user, 'public.cms_schema_migrations', 'SELECT') AS migration_select,
         has_sequence_privilege(current_user, 'public.admin_audit_log_id_seq', 'USAGE') AS audit_sequence_usage,
         has_sequence_privilege(current_user, 'public.admin_audit_log_id_seq', 'SELECT') AS audit_sequence_select,
         has_sequence_privilege(current_user, 'public.admin_audit_log_id_seq', 'UPDATE') AS audit_sequence_update`
    );
    assert.deepEqual(Object.values(privileges[0]), [
      false, true, false, false, false, true, false, false, false,
      true, true, false, false, true, false, false, true, false, false
    ]);

    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1
    });
    await appPool.execute(
      "INSERT INTO admins (id, email, display_name, password_hash) VALUES (?, ?, ?, ?)",
      [adminId, email, "CMS Integration Test", passwordHash]
    );
    await appPool.execute(
      "INSERT INTO admin_roles (admin_id, role_code, assigned_by) VALUES (?, 'owner', ?)",
      [adminId, adminId]
    );

    server = http.createServer(app);
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
    const login = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: TEST_ORIGIN },
      body: JSON.stringify({ email, password: `${password}wrong` })
    });
    assert.equal(login.status, 401);

    const successfulLogin = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: TEST_ORIGIN },
      body: JSON.stringify({ email, password })
    });
    assert.equal(successfulLogin.status, 200);
    const loginBody = await successfulLogin.json();
    sessionCookie = successfulLogin.headers.get("set-cookie").split(";")[0];
    assert.deepEqual(loginBody.admin.roles, ["owner"]);

    const headers = {
      "Content-Type": "application/json",
      Cookie: sessionCookie,
      Origin: TEST_ORIGIN,
      "X-CSRF-Token": loginBody.csrfToken
    };
    const createRelease = async (label) => {
      const response = await fetch(`${baseUrl}/admin/releases`, {
        method: "POST",
        headers,
        body: JSON.stringify({ label })
      });
      assert.equal(response.status, 201);
      const result = await response.json();
      releaseIds.push(result.release.id);
      return result.release.id;
    };
    const deleteRelease = async (releaseId) => {
      const response = await fetch(`${baseUrl}/admin/releases/${releaseId}`, {
        method: "DELETE",
        headers
      });
      assert.equal(response.status, 204);
    };
    const saveContent = async (releaseId) => {
      const response = await fetch(`${baseUrl}/admin/releases/${releaseId}/content`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ content: releaseContent() })
      });
      assert.equal(response.status, 200);
    };
    const publish = async (releaseId) => {
      const response = await fetch(`${baseUrl}/admin/releases/${releaseId}/publish`, {
        method: "POST",
        headers,
        body: "{}"
      });
      assert.equal(response.status, 200);
    };

    const disposableDraft = await createRelease("Integration draft deletion");
    await deleteRelease(disposableDraft);

    const firstRelease = await createRelease("Integration publish");
    const draftContent = await fetch(`${baseUrl}/admin/releases/${firstRelease}/content`, {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(draftContent.status, 200);
    await saveContent(firstRelease);

    const revisionResponse = await fetch(`${baseUrl}/admin/releases/${firstRelease}/revisions`, {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(revisionResponse.status, 200);
    const revisions = (await revisionResponse.json()).revisions;
    assert.equal(revisions.length, 1);

    const restoreResponse = await fetch(
      `${baseUrl}/admin/releases/${firstRelease}/revisions/${revisions[0].id}/restore`,
      { method: "POST", headers, body: "{}" }
    );
    assert.equal(restoreResponse.status, 200);
    assert.deepEqual(await restoreResponse.json(), { restored: true });
    await saveContent(firstRelease);

    const previewResponse = await fetch(`${baseUrl.replace("/api/v1", "")}/admin/preview/${firstRelease}`, {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(previewResponse.status, 200);
    const previewContent = await fetch(`${baseUrl}/admin/releases/${firstRelease}/preview-content`, {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(previewContent.status, 200);

    await publish(firstRelease);
    const publicResponse = await fetch(`${baseUrl}/public/content`);
    assert.equal(publicResponse.status, 200);
    assert.equal((await publicResponse.json()).content.profile.full_name, "Integration Test");

    const secondRelease = await createRelease("Integration rollback");
    await saveContent(secondRelease);
    await publish(secondRelease);
    const rollback = await fetch(`${baseUrl}/admin/releases/rollback/${firstRelease}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ note: "integration rollback" })
    });
    assert.equal(rollback.status, 200);
    assert.deepEqual((await rollback.json()).publication, {
      currentReleaseId: firstRelease,
      previousReleaseId: secondRelease
    });

    const savedHistory = await adminPool.query(
      `SELECT
         (SELECT count(*) FROM publication_history
          WHERE target_release_id = ANY($1::uuid[])) AS publication_count,
         (SELECT count(*) FROM admin_audit_log
          WHERE actor_admin_id = $2 AND release_id = ANY($1::uuid[])) AS audit_count`,
      [releaseIds, adminId]
    );
    assert.equal(Number(savedHistory.rows[0].publication_count), 3);
    assert.ok(Number(savedHistory.rows[0].audit_count) >= 5);

    const logout = await fetch(`${baseUrl}/auth/logout`, {
      method: "POST",
      headers
    });
    assert.equal(logout.status, 204);
  } finally {
    if (fixturesCreated) {
      await adminPool.query(
        "UPDATE site_publication SET current_release_id = NULL WHERE current_release_id = ANY($1::uuid[])",
        [releaseIds]
      );
      await adminPool.query(
        "DELETE FROM publication_history WHERE previous_release_id = ANY($1::uuid[]) OR target_release_id = ANY($1::uuid[])",
        [releaseIds]
      );
      await adminPool.query(
        "DELETE FROM admin_audit_log WHERE actor_admin_id = $1 OR release_id = ANY($2::uuid[])",
        [adminId, releaseIds]
      );
      await adminPool.query("DELETE FROM content_releases WHERE id = ANY($1::uuid[])", [releaseIds]);
      await adminPool.query("DELETE FROM admins WHERE id = $1", [adminId]);
    }
  }
});
