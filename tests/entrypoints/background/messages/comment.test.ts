import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { comment } from "@/entrypoints/background/messages/interactions/comment";
import { Kind, REDDIT_LINK_DOMAIN, Website } from "@/utils/constants";
import type { CommentRequest } from "@/utils/types/network-requests";

const { mockedFetch, mockedGetUser } = vi.hoisted(() => ({
	mockedFetch: vi.fn<typeof fetch>(),
	mockedGetUser: vi.fn<() => unknown>(),
}));

vi.mock("@/entrypoints/background/messages/get-user", () => ({
	getUser: mockedGetUser,
}));

vi.mock("@/utils/settings", () => ({
	Settings: {
		LEMMYDOMAIN: "lemmyDomain",
		LEMMYTOKEN: "lemmyToken",
	},
	getValue: vi.fn(),
}));

const now = 1_800_000_000;
const username = `${REDDIT_LINK_DOMAIN}/user/test-author`;

function lightweightResponse(permalink: string | undefined) {
	const attribute = permalink ? ` data-permalink="${permalink}"` : "";

	return {
		json: {
			data: {
				things: [
					{
						data: {
							content: `<div class="thing"${attribute}></div>`,
							contentHTML: "<p>not the body we render</p>",
							contentText: "test comment",
							id: "t1_comment",
							link: "t3_thread",
							parent: "t3_thread",
							replies: "",
						},
						kind: "t1",
					},
				],
			},
			errors: [],
		},
	};
}

function documentedResponse() {
	return {
		json: {
			data: {
				things: [
					{
						data: {
							author: "documented-author",
							body: "documented body",
							children: [],
							controversiality: 0,
							created_utc: 1_700_000_000,
							distinguished: "moderator",
							edited: false,
							id: "documented",
							is_submitter: false,
							likes: false,
							locked: false,
							name: "t1_documented",
							parent_id: "t3_thread",
							permalink: "/r/videos/comments/thread/title/documented/",
							replies: "",
							score: 7,
							score_hidden: false,
							stickied: false,
						},
						kind: "t1",
					},
				],
			},
			errors: [],
		},
	};
}

async function postComment(
	response: unknown,
	overrides: Partial<CommentRequest> = {},
) {
	mockedFetch.mockResolvedValue(Response.json(response, { status: 200 }));

	const result = await comment({
		id: "t1_comment",
		isEdit: false,
		text: "test comment",
		threadId: "thread",
		website: Website.REDDIT,
		...overrides,
	});

	if (!result.success) {
		throw new Error(result.errorMessage);
	}

	return result.value;
}

describe("comment interaction", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.stubGlobal("fetch", mockedFetch);
		vi.spyOn(Date, "now").mockReturnValue(now * 1000);
		mockedGetUser.mockResolvedValue({
			success: true,
			value: {
				isSuspended: false,
				token: "modhash",
				username,
				website: Website.REDDIT,
			},
		});
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	it("maps the lightweight comment response returned by posting", async () => {
		const posted = await postComment(
			lightweightResponse("/r/videos/comments/thread/title/comment/"),
		);

		expect(posted).toStrictEqual({
			author: "test-author",
			authorLink: username,
			body: "test comment",
			bodyHtml: "<p>test comment</p>\n",
			childCount: 0,
			controversial: false,
			createdTimestamp: now,
			distinguishedPoster: undefined,
			editedTimestamp: undefined,
			fullId: "t1_comment",
			id: "comment",
			kind: Kind.COMMENT,
			link: `${REDDIT_LINK_DOMAIN}/r/videos/comments/thread/title/comment/`,
			locked: false,
			parent: "t3_thread",
			remainingChildren: 0,
			replies: [],
			score: 0,
			scoreHidden: false,
			stickied: false,
			thread: "thread",
			userVote: 1,
			website: Website.REDDIT,
		});
		expect(mockedFetch).toHaveBeenCalledOnce();
	});

	it("builds the permalink when the lightweight response has none", async () => {
		const posted = await postComment(lightweightResponse(undefined));

		expect(posted.link).toBe(
			`${REDDIT_LINK_DOMAIN}/comments/thread/_/t1_comment`,
		);
	});

	it("marks a lightweight comment response from an edit as edited", async () => {
		const edited = await postComment(
			lightweightResponse("/r/videos/comments/thread/title/comment/"),
			{ isEdit: true },
		);

		expect(edited.editedTimestamp).toBe(now);
		expect(edited.body).toBe("test comment");
		expect(edited.bodyHtml).toBe("<p>test comment</p>\n");
	});

	it("surfaces a reddit error that carries a field name", async () => {
		mockedFetch.mockResolvedValue(
			Response.json(
				{
					json: {
						data: { things: [] },
						errors: [["RATELIMIT", "you are doing that too much", "ratelimit"]],
					},
				},
				{ status: 200 },
			),
		);

		await expect(
			comment({
				id: "t1_comment",
				isEdit: false,
				text: "test comment",
				threadId: "thread",
				website: Website.REDDIT,
			}),
		).resolves.toStrictEqual({
			errorMessage: "you are doing that too much",
			success: false,
		});
	});

	it("still maps the documented comment response", async () => {
		const posted = await postComment(documentedResponse());

		expect(posted).toMatchObject({
			author: "documented-author",
			authorLink: `${REDDIT_LINK_DOMAIN}/user/documented-author`,
			body: "documented body",
			bodyHtml: "<p>documented body</p>\n",
			createdTimestamp: 1_700_000_000,
			distinguishedPoster: "moderator",
			editedTimestamp: undefined,
			fullId: "t1_documented",
			id: "documented",
			kind: Kind.COMMENT,
			link: `${REDDIT_LINK_DOMAIN}/r/videos/comments/thread/title/documented/`,
			parent: "t3_thread",
			score: 8,
			thread: "thread",
			userVote: -1,
			website: Website.REDDIT,
		});
	});
});
