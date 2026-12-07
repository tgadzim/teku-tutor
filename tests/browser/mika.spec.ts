import { expect, test } from "@playwright/test";

test("Mika's Year 4 English result survives signing out and stays separate from Rafi's plan", async ({ page }) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const select = (name: string) => page.getByRole("combobox", { name, exact: true });
  const note = "Dummy browser test: found “at the library” and missed the dry-leaf count.";
  const login = async () => {
    await expect(page.getByRole("heading", { name: "Adult sign-in" })).toBeVisible();
    await page.getByRole("textbox", { name: "Email" }).fill("prototype-owner@example.test");
    await page.getByLabel("Password", { exact: true }).fill("Local-prototype-only-2027!");
    await button("Sign in").click();
    await expect(page.getByRole("heading", { name: "Platform superadmin" })).toBeVisible();
  };
  const selectMika = async () => {
    await select("Active learner").selectOption({ label: "Mika · Year 4 · 2027" });
    await expect(page.getByRole("heading", { name: "Mika’s weekly plan" })).toBeVisible();
  };

  await page.goto("/");
  await expect(page.getByText("Local emulator", { exact: true })).toBeVisible();
  await login();
  await page.getByRole("textbox", { name: "Household name" }).fill("Browser test household");
  await button("Create household").click();
  await button("Open learning workspace").click();
  await button("Load fictional profiles").click();
  await selectMika();

  const scheduledDay = await select("Schedule The class garden visit").inputValue();
  const nextDate = new Date(`${scheduledDay}T00:00:00Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 7);
  const followUp = nextDate.toISOString().slice(0, 10);
  await button("Schedule lesson").click();
  const lesson = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "The class garden visit" }) });
  await lesson.getByText("Open lesson · 30 minutes", { exact: true }).click();
  await lesson.getByText("Parent teaching guide", { exact: true }).click();
  await expect(lesson.getByText(/Model scanning/)).toBeVisible();
  await expect(lesson.getByRole("heading", { name: "Worksheet" })).toBeVisible();
  await lesson.getByText("Reveal the phrase", { exact: true }).click();
  await expect(lesson.getByText("“walk to the garden”", { exact: true })).toBeVisible();
  await lesson.getByText("Parent answer key and rubric", { exact: true }).click();
  await expect(lesson.getByText(/Four independent answers/)).toBeVisible();

  await lesson.getByText("Record progress", { exact: true }).click();
  await select("Completion").selectOption("true");
  await page.getByRole("spinbutton", { name: "Score out of 5" }).fill("4");
  await select("Support").selectOption("Independent");
  await page.getByRole("textbox", { name: "Observation or supporting phrase" }).fill(note);
  await select("Mastery").selectOption("Practising");
  await page.getByLabel("Follow-up date", { exact: true }).fill(followUp);
  await button("Save progress").click();
  await expect(page.getByText("Progress saved.", { exact: true })).toBeVisible();
  await expect(lesson.getByText(/Completed · 4\/5 · Practising/)).toBeVisible();

  await button("Sign out").click();
  await expect(lesson).toHaveCount(0);
  await login();
  await button("Open learning workspace").click();
  await selectMika();
  await expect(lesson.getByText(/Completed · 4\/5 · Practising/)).toBeVisible();
  await lesson.getByText("Record progress", { exact: true }).click();
  await expect(select("Completion")).toHaveValue("true");
  await expect(page.getByRole("spinbutton", { name: "Score out of 5" })).toHaveValue("4");
  await expect(select("Support")).toHaveValue("Independent");
  await expect(page.getByRole("textbox", { name: "Observation or supporting phrase" })).toHaveValue(note);
  await expect(select("Mastery")).toHaveValue("Practising");
  await expect(page.getByLabel("Follow-up date", { exact: true })).toHaveValue(followUp);

  await test.step("Switch to Rafi and back without leaking Mika’s progress", async () => {
    await select("Active learner").selectOption({ label: "Rafi · Year 2 · 2027" });
    await expect(page.getByRole("heading", { name: "Rafi’s weekly plan" })).toBeVisible();
    await expect(page.getByText("No lessons scheduled this week.", { exact: true })).toBeVisible();
    await expect(lesson).toHaveCount(0);
    await expect(page.getByRole("textbox", { name: "Observation or supporting phrase" })).toHaveCount(0);

    await selectMika();
    await expect(lesson.getByText(/Completed · 4\/5 · Practising/)).toBeVisible();
    await lesson.getByText("Record progress", { exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Observation or supporting phrase" })).toHaveValue(note);
  });
});
