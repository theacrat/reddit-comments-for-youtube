import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getMoreChildren } from "@/entrypoints/background/messages/get-more-children";
import { Kind, RedditCommentSort, Website } from "@/utils/constants";
import type { GetMoreChildrenRequest } from "@/utils/types/network-requests";

const { mockedFetch } = vi.hoisted(() => ({
	mockedFetch: vi.fn<typeof fetch>(),
}));

vi.mock("@/utils/settings", () => ({
	Settings: {
		LEMMYDOMAIN: "lemmyDomain",
		LEMMYTOKEN: "lemmyToken",
	},
	getValue: vi.fn(),
}));

interface BuildLightweightThingParams {
	author?: string;
	authorClasses?: string;
	contentText?: string;
	created?: string;
	edited?: string;
	id: string;
	parent: string;
	permalink?: string;
	score?: number;
	voteClass?: "dislikes" | "likes" | "unvoted";
}

function buildLightweightComment({
	author = "second-author",
	authorClasses = "author may-blank",
	contentText = "A lightweight **reply**.",
	created = "2026-01-02T03:04:05+00:00",
	edited,
	id,
	parent,
	permalink = "/r/test/comments/thread1/title/1/",
	score = 7,
	voteClass = "unvoted",
}: BuildLightweightThingParams) {
	const content = `
<div class="thing" data-author="${author}" data-permalink="${permalink}">
  <a href="https://www.reddit.com/user/${author}" class="${authorClasses}">${author}</a>
  <div class="midcol ${voteClass}"></div>
  <span class="score dislikes" title="${score - 1}"></span>
  <span class="score unvoted" title="${score}"></span>
  <span class="score likes" title="${score + 1}"></span>
  <time datetime="${created}" class="live-timestamp"></time>
  ${edited ? `<time class="edited-timestamp" datetime="${edited}"></time>` : ""}
</div>`;

	return {
		data: {
			content,
			contentHTML: "<div></div>",
			contentText,
			id,
			link: "t3_thread1",
			parent,
			replies: "",
		},
		kind: "t1",
	};
}

function buildLightweightMore(id: string, parent: string) {
	return {
		data: {
			content: "",
			contentHTML: "",
			contentText: "",
			id,
			link: "t3_thread1",
			parent,
			replies: "",
		},
		kind: "more",
	};
}

function buildDocumentedComment() {
	return {
		data: {
			author: "documented-author",
			body: "A documented reply.",
			controversiality: false,
			created_utc: 1_764_000_000,
			distinguished: "moderator",
			edited: false,
			id: "doc1",
			is_submitter: false,
			likes: false,
			locked: false,
			name: "t1_doc1",
			parent_id: "t3_thread1",
			permalink: "/r/test/comments/thread1/title/doc1/",
			replies: "",
			score: 9,
			score_hidden: false,
			stickied: false,
		},
		kind: "t1",
	};
}

function mockThingsResponse(things: unknown[]) {
	mockedFetch.mockResolvedValue(Response.json({ json: { data: { things } } }));
}

function buildRequest(parent: string): GetMoreChildrenRequest {
	return {
		moreChildren: {
			children: [parent],
			count: 2,
			fullId: "t1_more1",
			id: "more1",
			kind: Kind.MORE,
			parent,
			threadId: "t3_thread1",
			website: Website.REDDIT,
		},
		page: 1,
		sort: RedditCommentSort.BEST,
	};
}

describe("getMoreChildren Reddit replies", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.stubGlobal("fetch", mockedFetch);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	it("maps lightweight replies and the continue-thread entry under the requested parent", async () => {
		mockThingsResponse([
			buildLightweightComment({
				author: "first-author",
				contentText: "The parent comment.",
				id: "t1_parent1",
				parent: "t3_thread1",
			}),
			buildLightweightComment({
				authorClasses: "author submitter may-blank",
				id: "t1_child1",
				parent: "t1_parent1",
			}),
			buildLightweightMore("t1__", "t1_parent1"),
		]);

		const response = await getMoreChildren(buildRequest("t1_parent1"));

		expect(response.success).toBe(true);

		if (!response.success) {
			return;
		}

		expect(response.value).toMatchObject([
			{
				author: "second-author",
				authorLink: "https://www.reddit.com/user/second-author",
				body: "A lightweight **reply**.",
				childCount: 0,
				controversial: false,
				createdTimestamp: 1_767_323_045,
				distinguishedPoster: "op",
				editedTimestamp: undefined,
				fullId: "t1_child1",
				id: "child1",
				kind: Kind.COMMENT,
				link: "https://www.reddit.com/r/test/comments/thread1/title/1/",
				locked: false,
				parent: "t1_parent1",
				remainingChildren: 0,
				replies: [],
				score: 7,
				scoreHidden: false,
				stickied: false,
				thread: "thread1",
				userVote: 0,
				website: Website.REDDIT,
			},
			{
				children: [],
				count: 0,
				fullId: "t1__",
				id: "_",
				kind: Kind.MORE,
				parent: "t1_parent1",
				threadId: "t3_thread1",
				website: Website.REDDIT,
			},
		]);

		const [comment] = response.value;
		expect(comment?.kind === Kind.COMMENT && comment.bodyHtml).toContain(
			"<strong>reply</strong>",
		);
	});

	it("still maps documented Reddit replies", async () => {
		mockThingsResponse([buildDocumentedComment()]);

		await expect(
			getMoreChildren(buildRequest("t3_thread1")),
		).resolves.toStrictEqual({
			success: true,
			value: [
				{
					author: "documented-author",
					authorLink: "https://www.reddit.com/user/documented-author",
					body: "A documented reply.",
					bodyHtml: "<p>A documented reply.</p>\n",
					childCount: 0,
					controversial: false,
					createdTimestamp: 1_764_000_000,
					distinguishedPoster: "moderator",
					editedTimestamp: undefined,
					fullId: "t1_doc1",
					id: "doc1",
					kind: Kind.COMMENT,
					link: "https://www.reddit.com/r/test/comments/thread1/title/doc1/",
					locked: false,
					parent: "t3_thread1",
					remainingChildren: 0,
					replies: [],
					score: 10,
					scoreHidden: false,
					stickied: false,
					thread: "thread1",
					userVote: -1,
					website: Website.REDDIT,
				},
			],
		});
	});
});
