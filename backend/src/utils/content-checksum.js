const crypto = require("node:crypto");

const stableStringify = (value) => {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
};

const checksumContent = (content) => crypto
  .createHash("sha256")
  .update(stableStringify(content))
  .digest("hex");

module.exports = { checksumContent };
