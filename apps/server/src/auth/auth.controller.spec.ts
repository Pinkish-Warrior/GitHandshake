import { HttpStatus } from "@nestjs/common";
import { Request, Response } from "express";
import { AuthController } from "./auth.controller";

const user = { id: 583231, github_username: "octocat" };

function mockResponse() {
  const res = {
    json: jest.fn(),
    status: jest.fn(),
    send: jest.fn(),
  };
  res.status.mockReturnValue(res);
  return res;
}

describe("AuthController", () => {
  let controller: AuthController;

  beforeEach(() => {
    controller = new AuthController();
  });

  describe("GET /auth/github/callback", () => {
    it("starts a session for the GitHub user and reports them as authenticated", async () => {
      const login = jest.fn((_user, done: (err?: Error) => void) => done());
      const req = { user, login } as unknown as Request;
      const res = mockResponse();

      await controller.githubAuthCallback(req, res as unknown as Response);

      expect(login).toHaveBeenCalledWith(user, expect.any(Function));
      expect(res.json).toHaveBeenCalledWith({ status: "authenticated", user });
    });

    it("fails without responding when the session cannot be created", async () => {
      const sessionError = new Error("session store unavailable");
      const login = jest.fn((_user, done: (err?: Error) => void) =>
        done(sessionError),
      );
      const req = { user, login } as unknown as Request;
      const res = mockResponse();

      await expect(
        controller.githubAuthCallback(req, res as unknown as Response),
      ).rejects.toBe(sessionError);
      expect(res.json).not.toHaveBeenCalled();
    });
  });

  describe("GET /auth/status", () => {
    it("returns the user when the session is authenticated", () => {
      const req = { user } as unknown as Request;
      expect(controller.getStatus(req)).toEqual({
        status: "authenticated",
        user,
      });
    });

    it("returns unauthenticated and no user data when there is no session", () => {
      const req = {} as Request;
      expect(controller.getStatus(req)).toEqual({ status: "unauthenticated" });
    });
  });

  describe("GET /auth/logout", () => {
    it("ends the session, then responds 200", () => {
      const logout = jest.fn((done: () => void) => done());
      const req = { logout } as unknown as Request;
      const res = mockResponse();

      controller.logout(req, res as unknown as Response);

      expect(logout).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
      expect(res.send).toHaveBeenCalled();
    });
  });
});
