import { describe, expect, it } from "vitest";

import { parseRedditLightweightContent } from "@/utils/tools/reddit-lightweight-tools";

interface BuildThingParams {
	author?: string;
	authorClasses?: string;
	created?: string;
	edited?: string;
	permalink?: string;
	score?: number;
	voteClass?: "dislikes" | "likes" | "unvoted";
}

function buildThingContent({
	author = "test-user",
	authorClasses = "author may-blank",
	created = "2026-01-02T03:04:05+00:00",
	edited,
	permalink = "/r/test/comments/abc/title/def/",
	score = 7,
	voteClass = "unvoted",
}: BuildThingParams = {}) {
	return `<div class="thing" data-author="${author}" data-permalink="${permalink}">
  <a href="https://www.reddit.com/user/${author}" class="${authorClasses}">${author}</a>
  <div class="midcol ${voteClass}"></div>
  <span class="score dislikes" title="${score - 1}"></span>
  <span class="score unvoted" title="${score}"></span>
  <span class="score likes" title="${score + 1}"></span>
  <time title="created" datetime="${created}" class="live-timestamp"></time>
  ${edited ? `<time class="edited-timestamp" datetime="${edited}">*</time>` : ""}
</div>`;
}

describe("parseRedditLightweightContent", () => {
	it("reads the unvoted score from the matching score span", () => {
		expect(parseRedditLightweightContent(buildThingContent())).toStrictEqual({
			author: "test-user",
			createdTimestamp: 1_767_323_045,
			distinguishedPoster: undefined,
			editedTimestamp: undefined,
			permalink: "/r/test/comments/abc/title/def/",
			score: 7,
			userVote: 0,
		});
	});

	it("subtracts the viewer's upvote from the likes score", () => {
		expect(
			parseRedditLightweightContent(buildThingContent({ voteClass: "likes" })),
		).toMatchObject({ score: 7, userVote: 1 });
	});

	it("adds the viewer's downvote back to the dislikes score", () => {
		expect(
			parseRedditLightweightContent(
				buildThingContent({ voteClass: "dislikes" }),
			),
		).toMatchObject({ score: 7, userVote: -1 });
	});

	it("reads the author, permalink and edited timestamp", () => {
		expect(
			parseRedditLightweightContent(
				buildThingContent({
					author: "another-user",
					created: "2026-02-03T04:05:06+00:00",
					edited: "2026-02-03T05:06:07+00:00",
					permalink: "/r/test/comments/abc/title/ghi/",
				}),
			),
		).toStrictEqual({
			author: "another-user",
			createdTimestamp: 1_770_091_506,
			distinguishedPoster: undefined,
			editedTimestamp: 1_770_095_167,
			permalink: "/r/test/comments/abc/title/ghi/",
			score: 7,
			userVote: 0,
		});
	});

	it("maps submitter to op", () => {
		expect(
			parseRedditLightweightContent(
				buildThingContent({ authorClasses: "author submitter may-blank" }),
			),
		).toMatchObject({ distinguishedPoster: "op" });
	});

	it("maps moderator to moderator", () => {
		expect(
			parseRedditLightweightContent(
				buildThingContent({ authorClasses: "author moderator may-blank" }),
			),
		).toMatchObject({ distinguishedPoster: "moderator" });
	});

	it("maps admin to admin", () => {
		expect(
			parseRedditLightweightContent(
				buildThingContent({ authorClasses: "author admin may-blank" }),
			),
		).toMatchObject({ distinguishedPoster: "admin" });
	});

	it("prefers submitter over admin when both classes are present", () => {
		expect(
			parseRedditLightweightContent(
				buildThingContent({
					authorClasses: "author submitter admin may-blank",
				}),
			),
		).toMatchObject({ distinguishedPoster: "op" });
	});

	it("returns mapper defaults for unparseable content", () => {
		expect(parseRedditLightweightContent("")).toStrictEqual({
			author: "",
			createdTimestamp: 0,
			distinguishedPoster: undefined,
			editedTimestamp: undefined,
			permalink: "",
			score: 0,
			userVote: 0,
		});
	});
});
