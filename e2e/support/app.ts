import { test as base, expect, type APIRequestContext, type APIResponse, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

export interface TestUser {
  _id: string;
  name?: string;
  email?: string;
  type: "anonymous" | "free" | "premium";
  operations?: unknown[];
  remaining_operations?: number | null;
}

export interface TestSession {
  user: TestUser;
  token: string;
}

export interface ProjectImage {
  _id: string;
  name: string;
  url: string;
  media_type?: "image" | "video";
  video?: { duration?: number };
}

export interface StoredTool {
  _id: string;
  position: number;
  procedure: string;
  params: Record<string, unknown>;
}

export interface Project {
  _id: string;
  name: string;
  version: number;
  imgs: ProjectImage[];
  tools: StoredTool[];
}

export interface ProjectResults {
  imgs: Array<{ name: string; url: string; type?: string }>;
  texts: Array<{ name: string; url: string }>;
}

export type MediaKind = "image" | "video";

const FIXTURE_DIR = path.resolve(__dirname, "..", "fixtures");

const FIXTURES: Record<MediaKind, { endpoint: string; field: string; name: string; mimeType: string }> = {
  image: { endpoint: "img", field: "image", name: "colors.png", mimeType: "image/png" },
  video: { endpoint: "video", field: "video", name: "sample.mp4", mimeType: "video/mp4" },
};

function authHeaders(session: TestSession): Record<string, string> {
  return { Authorization: `Bearer ${session.token}` };
}

export class App {
  private readonly users: TestSession[] = [];

  constructor(
    private readonly page: Page,
    private readonly request: APIRequestContext,
  ) {}

  async registerUser(): Promise<TestSession> {
    const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
    const response = await this.request.post("/api-gateway/users/", {
      data: { name: "E2E User", email, password: "password123", type: "free" },
    });
    expect(response.status(), await response.text()).toBe(201);
    const body = await response.json();
    const session: TestSession = {
      user: { ...body.user, _id: String(body.user._id) },
      token: body.jwt,
    };
    this.users.push(session);
    return session;
  }

  async createProject(
    session: TestSession,
    name: string,
    media: MediaKind[] = [],
  ): Promise<Project> {
    const response = await this.request.post(`/api-gateway/projects/${session.user._id}`, {
      headers: authHeaders(session),
      data: { name },
    });
    expect(response.status(), await response.text()).toBe(201);
    const created = (await response.json()) as Project;
    let version = created.version;

    for (const kind of media) {
      const fixture = FIXTURES[kind];
      const buffer = fs.readFileSync(path.join(FIXTURE_DIR, fixture.name));
      const upload = await this.request.post(
        `/api-gateway/projects/${session.user._id}/${created._id}/${fixture.endpoint}`,
        {
          headers: {
            ...authHeaders(session),
            "X-Project-Version": String(version),
          },
          multipart: {
            [fixture.field]: {
              name: fixture.name,
              mimeType: fixture.mimeType,
              buffer,
            },
          },
        },
      );
      expect(upload.status(), await upload.text()).toBe(204);
      version = Number(upload.headers()["x-project-version"] ?? version);
    }

    return this.getProject(session, created._id);
  }

  async openProject(
    session: TestSession,
    project: Project,
    options: { view?: "grid" | "carousel"; mode?: "edit" | "results" } = {},
  ): Promise<void> {
    const { view = "carousel", mode = "edit" } = options;
    await this.page.addInitScript((storedSession) => {
      localStorage.setItem("session", JSON.stringify(storedSession));
    }, session);
    const query = new URLSearchParams({ mode, view });
    await this.page.goto(`/dashboard/${project._id}?${query.toString()}`);
    await expect(
      this.page.getByRole("heading", { name: project.name, exact: true }),
    ).toBeVisible();

    if (view === "carousel") {
      await expect(this.page.getByText(`1 / ${project.imgs.length}`, { exact: true })).toBeVisible();
      await expect(this.page.getByRole("button", { name: "Color LUT", exact: true })).toBeEnabled();
    } else {
      await expect(this.page.locator("button.aspect-square").first()).toBeVisible();
    }
  }

  async getProject(session: TestSession, projectId: string): Promise<Project> {
    const response = await this.request.get(
      `/api-gateway/projects/${session.user._id}/${projectId}`,
      { headers: authHeaders(session) },
    );
    expect(response.status(), await response.text()).toBe(200);
    return (await response.json()) as Project;
  }

  async getResults(session: TestSession, projectId: string): Promise<ProjectResults> {
    const response = await this.request.get(
      `/api-gateway/projects/${session.user._id}/${projectId}/process/url`,
      { headers: authHeaders(session) },
    );
    expect(response.status(), await response.text()).toBe(200);
    return (await response.json()) as ProjectResults;
  }

  async addToolRaw(
    session: TestSession,
    projectId: string,
    procedure: string,
    params: unknown,
  ): Promise<APIResponse> {
    const project = await this.getProject(session, projectId);
    return this.request.post(`/api-gateway/projects/${session.user._id}/${projectId}/tool`, {
      headers: {
        ...authHeaders(session),
        "X-Project-Version": String(project.version),
      },
      data: { procedure, params },
    });
  }

  async download(url: string): Promise<Buffer> {
    const response = await this.request.get(url);
    expect(response.status()).toBe(200);
    return response.body();
  }

  async openTool(label: string): Promise<void> {
    const button = this.page.getByRole("button", { name: label, exact: true });
    await expect(button).toBeEnabled();
    await button.click();
    await expect(this.page.getByRole("button", { name: "Save", exact: true })).toBeVisible();
  }

  async closeToolMenu(): Promise<void> {
    await this.page.keyboard.press("Escape");
    await expect(this.page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
  }

  async setSlider(
    value: number,
    options: { min: number; max: number; step: number },
  ): Promise<void> {
    const slider = this.page.locator('[role="slider"]:not(.react-colorful *)');
    await expect(slider).toHaveCount(1);
    await slider.focus();
    const total = Math.round((options.max - options.min) / options.step);
    const target = Math.round((value - options.min) / options.step);
    const fromStart = target <= total / 2;
    await slider.press(fromStart ? "Home" : "End");
    const presses = fromStart ? target : total - target;
    for (let i = 0; i < presses; i++) {
      await slider.press(fromStart ? "ArrowRight" : "ArrowLeft");
    }
    await expect
      .poll(async () => Number(await slider.getAttribute("aria-valuenow")))
      .toBeCloseTo(value, 2);
  }

  async preview(): Promise<{ url: string; isVideo: boolean }> {
    await this.page.getByRole("button", { name: "Preview", exact: true }).click();
    const dialog = this.page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await expect(this.page.getByText("Preview timed out")).toHaveCount(0);
    const heading = await dialog.getByRole("heading").first().innerText();
    const isVideo = /Video Preview/i.test(heading);
    let url: string;
    if (isVideo) {
      const video = dialog.locator("video");
      await expect(video).toBeVisible();
      await expect.poll(() => video.getAttribute("src")).toBeTruthy();
      url = (await video.getAttribute("src")) as string;
    } else {
      const image = dialog.getByRole("img", { name: "Preview" });
      await expect(image).toBeVisible();
      await expect
        .poll(() => image.evaluate((element) => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth > 0))
        .toBe(true);
      url = await image.evaluate((element) => (element as HTMLImageElement).currentSrc || (element as HTMLImageElement).src);
    }
    return { url, isVideo };
  }

  async closePreview(): Promise<void> {
    const dialog = this.page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
  }

  async saveTool(procedure: string): Promise<void> {
    await this.page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(this.page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
    await expect(this.page.getByText(procedure, { exact: true })).toBeVisible({ timeout: 10_000 });
  }

  async applyProject(session: TestSession, projectId: string, expectedResults: number): Promise<ProjectResults> {
    await this.page.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(this.page).toHaveURL(/mode=results/, { timeout: 90_000 });
    await expect
      .poll(async () => (await this.getResults(session, projectId)).imgs.length, { timeout: 30_000 })
      .toBe(expectedResults);
    await expect(this.page.getByText("No results found")).toHaveCount(0);
    await expect(
      this.page.locator("button.aspect-square video, button.aspect-square img").first(),
    ).toBeVisible({ timeout: 15_000 });
    return this.getResults(session, projectId);
  }

  async cleanup(): Promise<void> {
    for (const session of this.users) {
      try {
        await this.request.delete(`/api-gateway/users/${session.user._id}`, {
          headers: authHeaders(session),
        });
      } catch {
        // best-effort cleanup; the test result is already decided
      }
    }
  }
}

export const test = base.extend<{ app: App }>({
  app: async ({ page, request }, use) => {
    const app = new App(page, request);
    await use(app);
    await app.cleanup();
  },
});

export { expect };
