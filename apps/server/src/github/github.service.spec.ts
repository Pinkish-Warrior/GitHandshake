import { ConfigService } from "@nestjs/config";

const listForRepo = jest.fn();
const getRepo = jest.fn();

jest.mock("@octokit/rest", () => ({
  Octokit: jest.fn().mockImplementation(() => ({
    rest: { issues: { listForRepo }, repos: { get: getRepo } },
  })),
}));
jest.mock("@octokit/auth-app", () => ({ createAppAuth: jest.fn() }));

import { GithubService } from "./github.service";

function serviceWithConfig(values: Record<string, string | undefined>) {
  const config = {
    get: jest.fn((key: string) => values[key]),
  } as unknown as ConfigService;
  return new GithubService(config);
}

describe("GithubService", () => {
  beforeEach(() => {
    listForRepo.mockReset();
    getRepo.mockReset();
  });

  describe("findGoodFirstIssues", () => {
    it("searches every beginner label and lists an issue only once even if it has several", async () => {
      const sharedIssue = { id: 1, title: "Has two beginner labels" };
      const issuesByLabel: Record<string, unknown[]> = {
        "good first issue": [sharedIssue, { id: 2, title: "Docs typo" }],
        "help wanted": [sharedIssue, { id: 3, title: "Add a test" }],
        "easy close": [],
      };
      listForRepo.mockImplementation(async ({ labels }) => ({
        data: issuesByLabel[labels],
      }));
      const service = serviceWithConfig({ NODE_ENV: "test" });

      const issues = await service.findGoodFirstIssues("facebook", "react");

      expect(listForRepo).toHaveBeenCalledTimes(3);
      for (const label of Object.keys(issuesByLabel)) {
        expect(listForRepo).toHaveBeenCalledWith({
          owner: "facebook",
          repo: "react",
          state: "open",
          labels: label,
        });
      }
      expect(issues.map((issue) => issue.id)).toEqual([1, 2, 3]);
    });
  });

  describe("getRepoLanguage", () => {
    it("returns null rather than undefined when GitHub reports no language", async () => {
      getRepo.mockResolvedValue({ data: { language: null } });
      const service = serviceWithConfig({ NODE_ENV: "test" });

      await expect(service.getRepoLanguage("octocat", "empty")).resolves.toBe(
        null,
      );
    });
  });

  describe("configuration", () => {
    it("refuses to start in production without GitHub App credentials", () => {
      expect(() => serviceWithConfig({ NODE_ENV: "production" })).toThrow(
        "Missing GitHub App configuration environment variables.",
      );
    });

    it("starts in development without GitHub App credentials", () => {
      expect(() =>
        serviceWithConfig({ NODE_ENV: "development" }),
      ).not.toThrow();
    });
  });
});
