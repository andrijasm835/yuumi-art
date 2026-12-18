import assert from "node:assert/strict";
import test from "node:test";
import { parseReview } from "./reviews";

const review = { name: "Ana", comment: "Divno!", rating: 5 };

test("visitors cannot set moderation fields", () => {
  assert.deepEqual(parseReview({ ...review, name: " Ana ", status: "approved", id: "x" }), review);
});

test("only whole ratings from one to five are accepted", () => {
  for (const rating of [0, 6, 2.5, "5", null]) assert.equal(parseReview({ ...review, rating }), null);
  for (const rating of [1, 2, 3, 4, 5]) assert.ok(parseReview({ ...review, rating }));
});

test("name and comment are required and bounded", () => {
  for (const [key, max] of [["name", 60], ["comment", 1000]] as const) {
    for (const value of ["  ", null, "x".repeat(max + 1)]) {
      assert.equal(parseReview({ ...review, [key]: value }), null);
    }
  }
});
