import type { UserVote } from "@/utils/types/api-reponses";
import type { Comment } from "@/utils/types/elements";

const ANCHOR_TAG_REGEX = /<a\b([^>]*)>/g;
const DIV_TAG_REGEX = /<div\b([^>]*)>/g;
const SPAN_TAG_REGEX = /<span\b([^>]*)>/g;
const TIME_TAG_REGEX = /<time\b([^>]*)>/g;
const ATTRIBUTE_AUTHOR_REGEX = /\bdata-author="([^"]*)"/;
const ATTRIBUTE_CLASS_REGEX = /\bclass="([^"]*)"/;
const ATTRIBUTE_DATETIME_REGEX = /\bdatetime="([^"]*)"/;
const ATTRIBUTE_PERMALINK_REGEX = /\bdata-permalink="([^"]*)"/;
const ATTRIBUTE_TITLE_REGEX = /\btitle="([^"]*)"/;
const VOTE_CLASSES = ["unvoted", "likes", "dislikes"] as const;

interface RedditLightweightContent {
	author: string;
	createdTimestamp: number;
	distinguishedPoster: Comment["distinguishedPoster"];
	editedTimestamp: number | undefined;
	permalink: string;
	score: number;
	userVote: UserVote;
}

function getAttribute(attributes: string, regex: RegExp) {
	return regex.exec(attributes)?.[1] ?? "";
}

function getClasses(attributes: string) {
	return ATTRIBUTE_CLASS_REGEX.exec(attributes)?.[1]?.split(/\s+/) ?? [];
}

function getDistinguishedPoster(
	content: string,
): Comment["distinguishedPoster"] {
	let distinguishedPoster: Comment["distinguishedPoster"];

	for (const match of content.matchAll(ANCHOR_TAG_REGEX)) {
		const classes = getClasses(match[1] ?? "");

		if (!classes.includes("author")) {
			continue;
		}

		if (classes.includes("submitter")) {
			return "op";
		}

		if (classes.includes("admin")) {
			distinguishedPoster = "admin";
		} else if (classes.includes("moderator")) {
			distinguishedPoster = "moderator";
		}
	}

	return distinguishedPoster;
}

function getVote(content: string) {
	let userVote: UserVote = 0;
	let voteClass: string | undefined;

	for (const match of content.matchAll(DIV_TAG_REGEX)) {
		const classes = getClasses(match[1] ?? "");

		if (!classes.includes("midcol")) {
			continue;
		}

		voteClass = VOTE_CLASSES.find((candidate) => classes.includes(candidate));

		if (voteClass === "likes") {
			userVote = 1;
		} else if (voteClass === "dislikes") {
			userVote = -1;
		}

		break;
	}

	return { userVote, voteClass };
}

function getScore(
	content: string,
	voteClass: string | undefined,
	userVote: UserVote,
) {
	if (!voteClass) {
		return 0;
	}

	for (const match of content.matchAll(SPAN_TAG_REGEX)) {
		const attributes = match[1] ?? "";
		const classes = getClasses(attributes);

		if (!classes.includes("score") || !classes.includes(voteClass)) {
			continue;
		}

		const title = getAttribute(attributes, ATTRIBUTE_TITLE_REGEX);
		const score = Number(title);

		if (title !== "" && Number.isFinite(score)) {
			return score - userVote;
		}
	}

	return 0;
}

function getTimestamps(content: string) {
	let createdTimestamp = 0;
	let editedTimestamp: number | undefined;

	for (const match of content.matchAll(TIME_TAG_REGEX)) {
		const attributes = match[1] ?? "";
		const datetime = getAttribute(attributes, ATTRIBUTE_DATETIME_REGEX);
		const parsed = Date.parse(datetime);

		if (Number.isNaN(parsed)) {
			continue;
		}

		const timestamp = Math.trunc(parsed / 1000);
		const classes = getClasses(attributes);

		if (classes.includes("live-timestamp")) {
			createdTimestamp = timestamp;
		} else if (classes.includes("edited-timestamp")) {
			editedTimestamp = timestamp;
		}
	}

	return { createdTimestamp, editedTimestamp };
}

function parseRedditLightweightContent(
	content: string,
): RedditLightweightContent {
	const { userVote, voteClass } = getVote(content);
	const { createdTimestamp, editedTimestamp } = getTimestamps(content);

	return {
		author: getAttribute(content, ATTRIBUTE_AUTHOR_REGEX),
		createdTimestamp,
		distinguishedPoster: getDistinguishedPoster(content),
		editedTimestamp,
		permalink: getAttribute(content, ATTRIBUTE_PERMALINK_REGEX),
		score: getScore(content, voteClass, userVote),
		userVote,
	};
}

export { parseRedditLightweightContent };
