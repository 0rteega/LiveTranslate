import assert from "node:assert/strict";
import { test } from "node:test";
import { authOptions } from "../lib/auth";

test("authentication can return to the local operator without allowing external redirects", async () => {
  const redirect = authOptions.callbacks!.redirect!;
  const baseUrl = "https://192.168.1.153:3000";
  for (const url of ["https://localhost:3000/operator", "https://localhost:3000/login", baseUrl + "/operator"]) {
    assert.equal(await redirect({ url, baseUrl }), url);
  }
  for (const url of ["https://localhost:3001/operator", "https://localhost.example.com/", "//example.com/"]) {
    assert.equal(await redirect({ url, baseUrl }), baseUrl);
  }
});
