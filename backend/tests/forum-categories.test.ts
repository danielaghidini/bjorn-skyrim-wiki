import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, mock, test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import type { Server } from "node:http";
import { prisma } from "../src/db.js";
import { isBugReport, FORUM_CATEGORIES, BUG_REPORT_CATEGORIES } from "../../frontend/src/data/forumCategories.js";
import { FORUM_POST_CATEGORIES } from "../src/forumCategories.js";

process.env.JWT_SECRET = "local-forum-category-tests";
const { default: forumRoutes } = await import("../src/routes/forumRoutes.js");
Object.defineProperty(prisma, "forumPost", {
	value: { findUnique() {}, update() {} }, configurable: true,
});
Object.defineProperty(prisma, "user", {
	value: { findUnique() {} }, configurable: true,
});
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
	mock.method(prisma.user, "findUnique", async () => ({ id: "admin", role: "ADMIN" }));
	mock.method(prisma.forumPost, "findUnique", async () => ({ id: "post-1" }));
	mock.method(prisma.forumPost, "update", async (args: { data: { category: string } }) => {
		writes.push(args);
		return { id: "post-1", category: args.data.category };
	});
});
afterEach(() => mock.restoreAll());
after(async () => {
	await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
	await prisma.$disconnect();
});

async function move(category: unknown, claims: object | null = { id: "admin" }) {
	return fetch(`${origin}/api/forum/post-1/category`, {
		method: "PATCH",
		headers: { "Content-Type": "application/json", ...(claims ? {
			Authorization: `Bearer ${jwt.sign(claims, process.env.JWT_SECRET!)}`,
		} : {}) },
		body: JSON.stringify({ category, slug: "replacement", content: "replacement" }),
	});
}

test("an admin can choose every supported category, changing only category", async () => {
	assert.deepEqual([...FORUM_POST_CATEGORIES].sort(), [...FORUM_CATEGORIES, ...BUG_REPORT_CATEGORIES].sort());
	for (const category of FORUM_POST_CATEGORIES) {
		const response = await move(category, { userId: "admin" });
		assert.equal(response.status, 200);
		assert.deepEqual(await response.json(), { id: "post-1", category });
		assert.deepEqual(writes.at(-1), { where: { id: "post-1" }, data: { category } });
	}
});

test("anonymous users cannot move posts", async () => {
	assert.equal((await move("Bug Reports", null)).status, 401);
	assert.equal(writes.length, 0);
});

test("a post author or stale admin token cannot bypass the database role", async () => {
	mock.method(prisma.user, "findUnique", async () => ({ id: "author", role: "USER" }));
	assert.equal((await move("Bug Reports", { id: "author", role: "ADMIN" })).status, 403);
	assert.equal(writes.length, 0);
});

test("deleted users cannot moderate", async () => {
	mock.method(prisma.user, "findUnique", async () => null);
	assert.equal((await move("Bug Reports")).status, 403);
	assert.equal(writes.length, 0);
});

test("invalid categories and missing posts do not write", async () => {
	for (const category of [null, "", "Other", {}, ["Bug Reports"]]) {
		assert.equal((await move(category)).status, 400);
	}
	mock.method(prisma.forumPost, "findUnique", async () => null);
	assert.equal((await move("Bug Reports")).status, 404);
	assert.equal(writes.length, 0);
});

test("reports and legacy technical issues are separated from community discussions", () => {
	const categories = ["Bug Reports", "Technical Issues", "Questions", "General Discussion", "Mod Compatibility", "Announcements"];
	assert.deepEqual(categories.filter(isBugReport), ["Bug Reports", "Technical Issues"]);
	assert.deepEqual(categories.filter((category) => !isBugReport(category)), ["Questions", "General Discussion", "Mod Compatibility", "Announcements"]);
});
