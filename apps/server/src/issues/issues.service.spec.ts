import { Repository } from "typeorm";
import { GithubService } from "../github/github.service";
import { Issue } from "./entities/issue.entity";
import { IssuesService } from "./issues.service";

function mockRepository() {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    create: jest.fn((issue) => issue),
    save: jest.fn(async (issue) => ({ id: 99, ...issue })),
  };
}

function githubIssue(id: number, title: string, labels: string[]) {
  return {
    id,
    title,
    html_url: `https://github.com/facebook/react/issues/${id}`,
    labels: labels.map((name) => ({ name })),
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
  };
}

describe("IssuesService", () => {
  let repo: ReturnType<typeof mockRepository>;
  let github: {
    findGoodFirstIssues: jest.Mock;
    getRepoLanguage: jest.Mock;
  };
  let service: IssuesService;

  beforeEach(() => {
    repo = mockRepository();
    github = { findGoodFirstIssues: jest.fn(), getRepoLanguage: jest.fn() };
    service = new IssuesService(
      github as unknown as GithubService,
      repo as unknown as Repository<Issue>,
    );
  });

  describe("findAllIssues (filter by language)", () => {
    it("only queries issues in the requested language", async () => {
      const tsIssues = [{ id: 1, language: "TypeScript" }];
      repo.find.mockResolvedValue(tsIssues);

      const result = await service.findAllIssues("TypeScript");

      expect(repo.find).toHaveBeenCalledWith({
        where: { language: "TypeScript" },
      });
      expect(result).toBe(tsIssues);
    });

    it("returns every issue when no language is given", async () => {
      repo.find.mockResolvedValue([]);

      await service.findAllIssues();

      expect(repo.find).toHaveBeenCalledWith();
    });

    it("treats an empty language filter as no filter", async () => {
      repo.find.mockResolvedValue([]);

      await service.findAllIssues("");

      expect(repo.find).toHaveBeenCalledWith();
    });
  });

  describe("fetchAndSaveGoodFirstIssues", () => {
    it("tags each issue with the repo's language and label names", async () => {
      github.findGoodFirstIssues.mockResolvedValue([
        githubIssue(101, "Fix typo in docs", ["good first issue", "docs"]),
      ]);
      github.getRepoLanguage.mockResolvedValue("JavaScript");
      repo.findOne.mockResolvedValue(null);

      const [saved] = await service.fetchAndSaveGoodFirstIssues(
        "facebook",
        "react",
      );

      expect(github.findGoodFirstIssues).toHaveBeenCalledWith(
        "facebook",
        "react",
      );
      expect(saved).toMatchObject({
        githubIssueId: 101,
        repoName: "react",
        language: "JavaScript",
        labels: ["good first issue", "docs"],
        issueUrl: "https://github.com/facebook/react/issues/101",
      });
      expect(repo.save).toHaveBeenCalledTimes(1);
    });

    it("updates an issue it has already stored instead of saving a duplicate", async () => {
      github.findGoodFirstIssues.mockResolvedValue([
        githubIssue(101, "Fix typo in docs (updated title)", [
          "good first issue",
        ]),
      ]);
      github.getRepoLanguage.mockResolvedValue("JavaScript");
      repo.findOne.mockResolvedValue({ id: 7, githubIssueId: 101 });

      const [saved] = await service.fetchAndSaveGoodFirstIssues(
        "facebook",
        "react",
      );

      expect(repo.update).toHaveBeenCalledWith(
        7,
        expect.objectContaining({ title: "Fix typo in docs (updated title)" }),
      );
      expect(repo.save).not.toHaveBeenCalled();
      expect(saved).toMatchObject({ id: 7, githubIssueId: 101 });
    });
  });
});
