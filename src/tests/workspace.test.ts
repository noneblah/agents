import assert from "node:assert/strict";
import test from "node:test";
import { contentOpsWorkspace } from "../web/workspace.js";

test("workspace exposes the campaign and approval workflow without embedded credentials", () => {
  const html = contentOpsWorkspace();
  assert.match(html, /ContentOps Workspace/);
  assert.match(html, /campaigns\/generate/);
  assert.match(html, /posts\/preview/);
  assert.match(html, /posts\/publish/);
  assert.doesNotMatch(html, /LINKEDIN_CLIENT_SECRET|replace-with-a-long-random-value/);
});
