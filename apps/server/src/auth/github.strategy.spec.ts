import { ConfigService } from "@nestjs/config";
import { UsersService } from "../users/users.service";
import { GithubStrategy } from "./github.strategy";

const oauthConfig: Record<string, string> = {
  GITHUB_CLIENT_ID: "test-client-id",
  GITHUB_CLIENT_SECRET: "test-client-secret",
  GITHUB_CALLBACK_URL: "http://localhost:3001/api/auth/github/callback",
};

function configWith(values: Record<string, string>) {
  return {
    getOrThrow: jest.fn((key: string) => {
      if (!(key in values)) throw new Error(`Missing config: ${key}`);
      return values[key];
    }),
  } as unknown as ConfigService;
}

describe("GithubStrategy", () => {
  it("refuses to start without the OAuth client secret", () => {
    const incomplete = { ...oauthConfig };
    delete incomplete.GITHUB_CLIENT_SECRET;
    const usersService = { findOrCreate: jest.fn() } as unknown as UsersService;

    expect(
      () => new GithubStrategy(configWith(incomplete), usersService),
    ).toThrow("Missing config: GITHUB_CLIENT_SECRET");
  });

  describe("validate (after GitHub redirects back)", () => {
    it("finds or creates the user from the GitHub profile, including their avatar", async () => {
      const saved = { id: 583231, github_username: "octocat" };
      const findOrCreate = jest.fn().mockResolvedValue(saved);
      const strategy = new GithubStrategy(configWith(oauthConfig), {
        findOrCreate,
      } as unknown as UsersService);

      const result = await strategy.validate("access-token", "refresh-token", {
        id: 583231,
        username: "octocat",
        photos: [{ value: "https://avatars.githubusercontent.com/u/583231" }],
      });

      expect(findOrCreate).toHaveBeenCalledWith(
        583231,
        "octocat",
        "https://avatars.githubusercontent.com/u/583231",
      );
      expect(result).toBe(saved);
    });

    it("stores a null avatar when the profile has no photos", async () => {
      const findOrCreate = jest.fn().mockResolvedValue({});
      const strategy = new GithubStrategy(configWith(oauthConfig), {
        findOrCreate,
      } as unknown as UsersService);

      await strategy.validate("access-token", "refresh-token", {
        id: 1,
        username: "no-photo-user",
        photos: [],
      });

      expect(findOrCreate).toHaveBeenCalledWith(1, "no-photo-user", null);
    });
  });
});
