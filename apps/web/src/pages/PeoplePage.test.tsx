/** Covers People interactions and partial photo upload failures with a local fake API. */
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fireEvent } from "@testing-library/react";
import type { Person } from "@familypassportmap/shared";
import { jsonResponse, makePerson, mockFetch, type FetchCall } from "../test/api";
import { PeoplePage } from "./PeoplePage";

let people: Person[];
let calls: FetchCall[];

/**
 * Fakes the People API with an in-memory list, so adds, renames and deletes show up when the
 * page reloads. Visits are fixed: Alice has 2 states and 1 country.
 * @param owned - how many People the allowance says the User owns (defaults to the list size).
 */
function fakeServer(owned?: number) {
  ({ calls } = mockFetch({
    /**
     * Answers the GET /api/people fixture route.
     * @returns the fixture response for this request.
     */
    "GET /api/people": () => people,
    /**
     * Answers the GET /api/people/allowance fixture route.
     * @returns the fixture response for this request.
     */
    "GET /api/people/allowance": () => ({ owned: owned ?? people.length, max: 10 }),
    "GET /api/visits": [{ personId: "me", stateCodes: ["CA", "NY"] }],
    "GET /api/countries": [{ personId: "me", countryCodes: ["FR"] }],
    /**
     * Answers the POST /api/people fixture route.
     * @param call - the captured API request.
     * @returns the fixture response for this request.
     */
    "POST /api/people": (call: FetchCall) => {
      const person = makePerson({ id: `new-${people.length}`, ...(call.body as Partial<Person>) });
      people = [...people, person];
      return jsonResponse(201, person);
    },
    "POST /api/people/new-2/photo": jsonResponse(400, { error: "Photo couldn't be read as an image." }),
    /**
     * Answers the PATCH /api/people/sam fixture route.
     * @param call - the captured API request.
     * @returns the fixture response for this request.
     */
    "PATCH /api/people/sam": (call: FetchCall) => {
      people = people.map(
        /**
         * Builds the representation for each entry.
         * @param p - the Person or geography in the current list.
         * @returns the converted record or lookup entry.
         */
        (p) => (p.id === "sam" ? { ...p, ...(call.body as Partial<Person>) } : p));
      return people.find(
        /**
         * Finds the record with the matching identifier.
         * @param p - the Person or geography in the current list.
         * @returns whether this is the desired entry.
         */
        (p) => p.id === "sam");
    },
    /**
     * Answers the DELETE /api/people/sam fixture route.
     * @returns the fixture response for this request.
     */
    "DELETE /api/people/sam": () => {
      people = people.filter(
        /**
         * Mirrors the API removing Sam from the list.
         * @param p - a Person in the API fixture.
         * @returns true for People remaining after Sam's deletion.
         */
        (p) => p.id !== "sam");
      return jsonResponse(204);
    },
    /**
     * Answers the POST /api/people/sam/claim fixture route.
     * @returns the fixture response for this request.
     */
    "POST /api/people/sam/claim": () => {
      people = people.filter(
        /**
         * Mirrors Claim removing the former Primary Person.
         * @param p - a Person in the API fixture.
         * @returns true for People remaining after Claim.
         */
        (p) => p.id !== "me").map(
        /**
         * Builds the representation for each entry.
         * @param p - the Person or geography in the current list.
         * @returns the converted record or lookup entry.
         */
        (p) => ({ ...p, isPrimary: p.id === "sam" }));
      return people[0];
    },
  }));
}

/**
 * The list row for one Person.
 * @param name - the Person's name.
 * @returns the row's <li>.
 */
async function rowFor(name: string): Promise<HTMLElement> {
  const nameEl = await screen.findByText(name, { selector: "span" });
  return nameEl.closest("li")!;
}

/** Prepares independent fixture state before each case. */
beforeEach(() => {
  people = [
    makePerson({ id: "me", name: "Alice", isPrimary: true }),
    makePerson({ id: "sam", name: "Sam", colorHex: "#00aa00" }),
  ];
});

/** Groups checks for peoplePage. */
describe("PeoplePage", () => {
  /** Verifies that the page lists People with their state and country counts, marking You. */
  it("lists People with their state and country counts, marking You", async () => {
    fakeServer();
    render(<PeoplePage />);
    const alice = await rowFor("Alice");
    expect(within(alice).getByText("You")).toBeInTheDocument();
    expect(within(alice).getByText("2/50 states")).toBeInTheDocument();
    expect(within(alice).getByText("1/195 countries")).toBeInTheDocument();
    expect(within(await rowFor("Sam")).getByText("0/50 states")).toBeInTheDocument();
  });

  /** Verifies that the page offers no Delete or Set as me for your own Person. */
  it("offers no Delete or Set as me for your own Person", async () => {
    fakeServer();
    render(<PeoplePage />);
    const alice = await rowFor("Alice");
    expect(within(alice).queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    expect(within(alice).queryByRole("button", { name: "Set as me" })).not.toBeInTheDocument();
    expect(within(await rowFor("Sam")).getByRole("button", { name: "Delete" })).toBeInTheDocument();
  });

  /** Verifies that the page shows the empty state when there is no one. */
  it("shows the empty state when there is no one", async () => {
    people = [];
    fakeServer();
    render(<PeoplePage />);
    expect(await screen.findByText(/No one added yet/)).toBeInTheDocument();
  });

  /** Verifies that the page adds a Person with a name and a chosen color. */
  it("adds a Person with a name and a chosen color", async () => {
    fakeServer();
    render(<PeoplePage />);
    await rowFor("Alice");
    await userEvent.type(screen.getByPlaceholderText("e.g. Alice"), "  Zed ");
    fireEvent.change(screen.getByLabelText("Color"), { target: { value: "#ff0000" } });
    await userEvent.click(screen.getByRole("button", { name: "Add person" }));
    expect(await rowFor("Zed")).toBeInTheDocument();
    expect(calls.find(
      /**
       * Finds the expected method or request.
       * @param c - the country or recorded call currently being inspected.
       * @returns whether this is the desired entry.
       */
      (c) => c.method === "POST")?.body).toEqual({ name: "Zed", colorHex: "#ff0000" });
    expect(screen.getByPlaceholderText("e.g. Alice")).toHaveValue("");
  });

  /** Verifies that the page requires a name and a chosen color before sending anything. */
  it("requires a name and a chosen color before sending anything", async () => {
    fakeServer();
    render(<PeoplePage />);
    await rowFor("Alice");
    await userEvent.click(screen.getByRole("button", { name: "Add person" }));
    expect(screen.getByText("Name is required.")).toBeInTheDocument();
    expect(screen.getByText("Please choose a color.")).toBeInTheDocument();
    expect(calls.some(
      /**
       * Detects an unexpected create request after validation failed.
       * @param c - a request captured by the fetch mock.
       * @returns true for a POST request.
       */
      (c) => c.method === "POST")).toBe(false);
  });

  /** Verifies that the page rejects a photo of the wrong type before sending anything. */
  it("rejects a photo of the wrong type before sending anything", async () => {
    fakeServer();
    render(<PeoplePage />);
    await rowFor("Alice");
    await userEvent.type(screen.getByPlaceholderText("e.g. Alice"), "Zed");
    fireEvent.change(screen.getByLabelText("Color"), { target: { value: "#ff0000" } });
    const gif = new File(["gif"], "a.gif", { type: "image/gif" });
    fireEvent.change(screen.getByLabelText("Photo"), { target: { files: [gif] } });
    await userEvent.click(screen.getByRole("button", { name: "Add person" }));
    expect(screen.getByText("Photo must be JPEG, PNG, or WebP.")).toBeInTheDocument();
    expect(calls.some(
      /**
       * Checks that an unsupported photo stopped the create form from submitting.
       * @param c - a request captured by the fetch mock.
       * @returns true for a POST request.
       */
      (c) => c.method === "POST")).toBe(false);
  });

  /** Verifies that the page keeps a created Person visible when the optional photo fails. */
  it("keeps a created Person visible when the optional photo fails", async () => {
    fakeServer();
    render(<PeoplePage />);
    await rowFor("Alice");
    await userEvent.type(screen.getByPlaceholderText("e.g. Alice"), "Zed");
    fireEvent.change(screen.getByLabelText("Color"), { target: { value: "#ff0000" } });
    const photo = screen.getByLabelText<HTMLInputElement>("Photo");
    await userEvent.upload(photo, new File(["image"], "zed.png", { type: "image/png" }));
    await userEvent.click(screen.getByRole("button", { name: "Add person" }));

    expect(await rowFor("Zed")).toBeInTheDocument();
    const notice = screen.getByRole("status");
    expect(notice).toHaveTextContent("Zed was added. Open Edit on their row to retry the photo.");
    expect(notice).toHaveTextContent("Photo couldn't be read as an image.");
    expect(screen.getByPlaceholderText("e.g. Alice")).toHaveValue("");
    expect(photo.files).toHaveLength(0);
    expect(calls.filter(
      /**
       * Finds the request that actually saved Zed before the photo failed.
       * @param call - a request captured by the fetch mock.
       * @returns true for a Person creation request.
       */
      (call) => call.method === "POST" && call.url === "/api/people")).toHaveLength(1);
  });

  /** Verifies that the page shows the server's error when adding fails. */
  it("shows the server's error when adding fails", async () => {
    fakeServer();
    render(<PeoplePage />);
    await rowFor("Alice");
    // Swap the create route for a refusal.
    mockFetch({
      "POST /api/people": jsonResponse(409, { error: "You can have up to 10 people, including yourself." }),
    });
    await userEvent.type(screen.getByPlaceholderText("e.g. Alice"), "Zed");
    fireEvent.change(screen.getByLabelText("Color"), { target: { value: "#ff0000" } });
    await userEvent.click(screen.getByRole("button", { name: "Add person" }));
    expect(await screen.findByText("You can have up to 10 people, including yourself.")).toBeInTheDocument();
  });

  /** Verifies that the page disables the form and explains why at the 10-People cap. */
  it("disables the form and explains why at the 10-People cap", async () => {
    fakeServer(10);
    render(<PeoplePage />);
    expect(await screen.findByText("You can have up to 10 people, including yourself.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add person" })).toBeDisabled();
  });

  /** Verifies that the page renames a Person. */
  it("renames a Person", async () => {
    fakeServer();
    render(<PeoplePage />);
    await userEvent.click(within(await rowFor("Sam")).getByRole("button", { name: "Edit" }));
    const nameInput = screen.getByDisplayValue("Sam");
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "Samuel");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await rowFor("Samuel")).toBeInTheDocument();
    expect(calls.find(
      /**
       * Finds the expected method or request.
       * @param c - the country or recorded call currently being inspected.
       * @returns whether this is the desired entry.
       */
      (c) => c.method === "PATCH")?.body).toEqual({ name: "Samuel", colorHex: "#00aa00" });
  });

  /** Verifies that the page won't save a blank name. */
  it("won't save a blank name", async () => {
    fakeServer();
    render(<PeoplePage />);
    await userEvent.click(within(await rowFor("Sam")).getByRole("button", { name: "Edit" }));
    await userEvent.clear(screen.getByDisplayValue("Sam"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Name cannot be empty.")).toBeInTheDocument();
    expect(calls.some(
      /**
       * Detects a rename request when the edit form was invalid.
       * @param c - a request captured by the fetch mock.
       * @returns true for a PATCH request.
       */
      (c) => c.method === "PATCH")).toBe(false);
  });

  /** Verifies that the page deletes a Person only after the confirmation. */
  it("deletes a Person only after the confirmation", async () => {
    fakeServer();
    render(<PeoplePage />);
    await userEvent.click(within(await rowFor("Sam")).getByRole("button", { name: "Delete" }));
    expect(screen.getByText(/Their visited states and countries will also be removed/)).toBeInTheDocument();
    expect(calls.some(
      /**
       * Detects an early deletion before the User confirms.
       * @param c - a request captured by the fetch mock.
       * @returns true for a DELETE request.
       */
      (c) => c.method === "DELETE")).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Confirm delete" }));
    await waitFor(
      /**
       * Retries until the expected render or request is observable.
       * @returns the output passed back to the caller.
       */
      () => expect(screen.queryByText("Sam", { selector: "span" })).not.toBeInTheDocument());
  });

  /** Verifies that cancelling the delete keeps the Person. */
  it("cancelling the delete keeps the Person", async () => {
    fakeServer();
    render(<PeoplePage />);
    await userEvent.click(within(await rowFor("Sam")).getByRole("button", { name: "Delete" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await rowFor("Sam")).toBeInTheDocument();
    expect(calls.some(
      /**
       * Detects a deletion after the User cancels the confirmation.
       * @param c - a request captured by the fetch mock.
       * @returns true for a DELETE request.
       */
      (c) => c.method === "DELETE")).toBe(false);
  });

  /** Verifies that Set as me explains the merge, then makes that Person You. */
  it("Set as me explains the merge, then makes that Person You", async () => {
    fakeServer();
    render(<PeoplePage />);
    await userEvent.click(within(await rowFor("Sam")).getByRole("button", { name: "Set as me" }));
    expect(screen.getByText(/"Alice" \(currently you\) will be merged in/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Set as me" }));
    expect(await within(await rowFor("Sam")).findByText("You")).toBeInTheDocument();
    expect(screen.queryByText("Alice", { selector: "span" })).not.toBeInTheDocument();
  });

  /** Verifies that the page shows a load error. */
  it("shows a load error", async () => {
    mockFetch({ "GET /api/people": jsonResponse(500, { error: "Database is down" }) });
    render(<PeoplePage />);
    expect(await screen.findByText("Database is down")).toBeInTheDocument();
  });
});
