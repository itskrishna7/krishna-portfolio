const assert = require("node:assert/strict");
const test = require("node:test");
const { COLLECTIONS } = require("../src/utils/release-content");
const { replaceReleaseContent } = require("../src/utils/release-content");
const { validateContentDocument } = require("../src/utils/content-validation");
const { checksumContent } = require("../src/utils/content-checksum");

const emptyDocument = () => Object.fromEntries(
  COLLECTIONS.map((collection) => [collection.key, collection.single ? null : []])
);

test("content validation requires the exact release document shape", () => {
  const document = emptyDocument();
  assert.deepEqual(validateContentDocument(document), document);
  assert.throws(
    () => validateContentDocument({ ...document, extra: "unsupported" }),
    { code: "INVALID_CONTENT_DOCUMENT" }
  );
  assert.throws(
    () => validateContentDocument({ ...document, projects: [{ id: "x", slug: "x" }] }),
    { code: "INVALID_CONTENT_DOCUMENT" }
  );
});

test("content validation rejects unsafe URLs and invalid visual values", () => {
  const unsafeUrlDocument = emptyDocument();
  unsafeUrlDocument.socialLinks = [{
    id: "00000000-0000-4000-8000-000000000001",
    label: "Portfolio",
    url: "javascript:alert(1)",
    accessible_label: "Portfolio",
    sort_order: 0
  }];
  assert.throws(
    () => validateContentDocument(unsafeUrlDocument),
    { code: "INVALID_CONTENT_DOCUMENT" }
  );

  const invalidThemeDocument = emptyDocument();
  invalidThemeDocument.theme = {
    primary_background_color: "#000000",
    secondary_background_color: "#000000",
    primary_text_color: "#000000",
    secondary_text_color: "#000000",
    muted_text_color: "#000000",
    accent_color: "#000000",
    highlight_color: "#000000",
    border_color: "#000000",
    card_background_color: "#000000",
    button_background_color: "#000000",
    heading_font: "Comic Sans",
    body_font: "Inter",
    accent_font: "JetBrains Mono",
    card_radius_px: 20,
    border_intensity: 0.25,
    card_surface: "translucent",
    section_spacing_px: 64
  };
  assert.throws(
    () => validateContentDocument(invalidThemeDocument),
    { code: "INVALID_CONTENT_DOCUMENT" }
  );
});

test("HTTPS URL validation accepts case-insensitive schemes and rejects unsafe or malformed URLs", () => {
  const makeDocument = (url) => {
    const document = emptyDocument();
    document.socialLinks = [{
      id: "00000000-0000-4000-8000-000000000001",
      label: "Portfolio",
      url,
      accessible_label: "Portfolio",
      sort_order: 0
    }];
    return document;
  };

  for (const url of [
    "https://example.com",
    "HTTPS://example.com",
    "Https://example.com"
  ]) {
    assert.equal(validateContentDocument(makeDocument(url)).socialLinks[0].url, url);
  }

  for (const url of [
    "http://example.com",
    "javascript:alert(1)",
    "https://[malformed"
  ]) {
    assert.throws(() => validateContentDocument(makeDocument(url)), {
      code: "INVALID_CONTENT_DOCUMENT"
    });
  }
});

test("content validation accepts nullable dates and normalizes database boolean values", () => {
  const document = emptyDocument();
  document.education = [{
    id: "00000000-0000-4000-8000-000000000001",
    institution: "Example University",
    degree: "",
    field_of_study: "",
    location: "",
    start_date: null,
    end_date: null,
    graduation_label: "",
    grade_label: "",
    is_current: 1,
    description: "",
    sort_order: 0
  }];
  const validated = validateContentDocument(document);
  assert.equal(validated.education[0].is_current, true);
  assert.equal(validated.education[0].start_date, null);
});

test("release content persistence deletes in reverse dependency order and parameterizes rows", async () => {
  const document = emptyDocument();
  document.technologies = [{
    id: "00000000-0000-4000-8000-000000000001",
    name: "  React  "
  }];
  const statements = [];
  const connection = {
    async execute(sql, values) {
      statements.push({ sql, values });
      return [{ affectedRows: 0 }];
    }
  };
  await replaceReleaseContent(
    connection,
    "00000000-0000-4000-8000-000000000002",
    validateContentDocument(document)
  );
  assert.match(statements[0].sql, /^DELETE FROM background_settings/);
  assert.match(statements.at(-1).sql, /INSERT INTO technologies/);
  assert.equal(statements.at(-1).values.at(-1), "react");
  assert.ok(statements.at(-1).sql.includes("?"));
  assert.equal(statements.at(-1).sql.includes("React"), false);
});

test("content revision checksums ignore object key ordering but preserve array ordering", () => {
  assert.equal(checksumContent({ b: 2, a: 1 }), checksumContent({ a: 1, b: 2 }));
  assert.notEqual(checksumContent({ items: [1, 2] }), checksumContent({ items: [2, 1] }));
});
