export const BUG_REPORT_CATEGORIES = ["Bug Reports", "Technical Issues"];

export const FORUM_CATEGORIES = [
	"Announcements",
	"General Discussion",
	"Guides & Tips",
	"Lore & Stories",
	"Mod Compatibility",
	"Off-Topic",
	"Questions",
	"Suggestions",
];

export const isBugReport = (category: string) =>
	BUG_REPORT_CATEGORIES.includes(category);
