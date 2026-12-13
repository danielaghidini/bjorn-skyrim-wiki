import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, mock, test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import type { Server } from "node:http";
import { prisma } from "../src/db.js";

process.env.JWT_SECRET = "local-forum-edit-tests";
const { default: forumRoutes } = await import("../src/routes/forumRoutes.js");
// Replace Prisma's proxy delegates with plain mocks: these HTTP tests never
// connect to a database or touch production data.
Object.defineProperty(prisma, "forumComment", {
	value: { findUnique() {}, update() {} }, configurable: true,
});
Object.defineProperty(prisma, "forumPost", {
	value: { findUnique() {}, findMany() {} }, configurable: true,
});
const createdAt = new Date("2026-03-12T12:00:00Z");
const ownComment = {
	id: "comment-1", authorId: "author-1", postId: "post-1",
	content: "Original reply", createdAt, updatedAt: createdAt,
	author: { name: "Mod Author" },
};
const post = {
	id: "post-1", slug: "test-post", title: "Test", content: "Question",
	category: "Questions", authorId: "someone-else", author: { name: "Player" },
	likes: 0, likedBy: [], createdAt,
	comments: [ownComment, { ...ownComment, id: "comment-2", authorId: "author-2" }],
};
let server: Server;
let origin: string;
let writes: unknown[];

before(async () => {
	const app = express();
	app.use(express.json());
	app.use("/api/forum", forumRoutes);
	server = await new Promise<Server>((resolve) => {
		const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
	});
	const address = server.address();
	assert.ok(address && typeof address === "object");
	origin = `http://127.0.0.1:${address.port}`;
});

beforeEach(() => {
	writes = [];
	mock.method(prisma.forumComment, "findUnique", async () => ownComment);
	mock.method(prisma.forumComment, "update", async (args: { data: { content: string } }) => {
		writes.push(args);
		return { ...ownComment, content: args.data.content };
	});
	mock.method(prisma.forumPost, "findUnique", async () => post);
	mock.method(prisma.forumPost, "findMany", async () => [post]);
});

afterEach(() => mock.restoreAll());
after(async () => {
	await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
	await prisma.$disconnect();
});

function token(claims: object = { id: "author-1" }) {
	return jwt.sign(claims, process.env.JWT_SECRET!);
}

async function patch(content: unknown, auth: string | null = token(), extra = {}) {
	return fetch(`${origin}/api/forum/comments/comment-1`, {
		method: "PATCH",
		headers: { "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
		body: JSON.stringify({ content, ...extra }),
	});
}

test("editing updates the existing reply, preserving its identity and date", async () => {
	const response = await patch("  Corrected reply\nwith details  ", token(), { authorId: "attacker", postId: "other-post" });
	assert.equal(response.status, 200);
	assert.deepEqual(await response.json(), {
		id: "comment-1", author: "Mod Author", text: "Corrected reply\nwith details", date: "2026-03-12", isAuthor: true,
	});
	assert.deepEqual(writes, [{
		where: { id: "comment-1", authorId: "author-1" },
		data: { content: "Corrected reply\nwith details" },
		include: { author: { select: { name: true } } },
	}]);
});

test("legacy userId tokens can still edit their own replies", async () => {
	assert.equal((await patch("Updated", token({ userId: "author-1" }))).status, 200);
});

test("anonymous and invalid-token requests cannot edit", async () => {
	assert.equal((await patch("Changed", null)).status, 401);
	assert.equal((await patch("Changed", "invalid-token")).status, 403);
	assert.equal(writes.length, 0);
});

test("another user cannot edit a reply, even with an admin role", async () => {
	for (const role of ["USER", "ADMIN"]) {
		assert.equal((await patch("Changed", token({ id: "author-2", role }))).status, 403);
	}
	assert.equal(writes.length, 0);
});

test("missing replies return 404 without writing", async () => {
	mock.method(prisma.forumComment, "findUnique", async () => null);
	assert.equal((await patch("Updated")).status, 404);
	assert.equal(writes.length, 0);
});

test("empty and non-text content is rejected without writing", async () => {
	for (const content of ["", " \n\t ", null, 123, {}, []]) {
		assert.equal((await patch(content)).status, 400);
	}
	assert.equal(writes.length, 0);
});

test("post list and detail expose ownership for each comment, never for guests", async () => {
	for (const path of ["/api/forum", "/api/forum/test-post"]) {
		for (const authenticated of [true, false]) {
			const response = await fetch(`${origin}${path}`, {
				headers: authenticated ? { Authorization: `Bearer ${token()}` } : {},
			});
			assert.equal(response.status, 200);
			const body = await response.json();
			const comments = (Array.isArray(body) ? body[0] : body).comments;
			assert.deepEqual(comments.map((comment: { isAuthor: boolean }) => comment.isAuthor), [authenticated, false]);
		}
	}
});

test("database failures return an error without exposing internals", async () => {
	mock.method(console, "error", () => {});
	mock.method(prisma.forumComment, "update", async () => { throw new Error("database unavailable"); });
	const response = await patch("Updated");
	assert.equal(response.status, 500);
	assert.deepEqual(await response.json(), { error: "Failed to update comment" });
});
