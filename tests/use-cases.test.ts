import { describe, expect, test } from "bun:test";
import { createInterpreter } from "../src/dsl/interpreter";
import { and, eq, exists, llm, withinMinutes } from "../src/dsl/operators";

describe("Assessment Use Cases", () => {
	const interpreter = createInterpreter();

	describe("Use Case 1: Correct Clock-In Method", () => {
		const rule = eq("correctClockInMethod", true);

		test("awards points when correct method used", async () => {
			const visit = {
				id: "visit-1",
				profileId: "emp-1",
				clockInTime: "2023-12-09T09:00:00Z",
				correctClockInMethod: true,
				documentation: null,
			};
			const result = await interpreter.evaluate(rule, visit);
			expect(result).toBe(true);
		});

		test("does not award points when incorrect method used", async () => {
			const visit = {
				id: "visit-2",
				profileId: "emp-1",
				clockInTime: "2023-12-09T09:00:00Z",
				correctClockInMethod: false,
				documentation: null,
			};
			const result = await interpreter.evaluate(rule, visit);
			expect(result).toBe(false);
		});
	});

	describe("Use Case 2: On-Time Clock In", () => {
		const rule = and(
			exists("clockInTime"),
			withinMinutes("clockInTime", "scheduledStartTime", 15),
		);

		test("awards points when clocking in within 15 minutes of scheduled start", async () => {
			const visit = {
				id: "visit-1",
				clockInTime: "2023-12-09T09:05:00Z",
				scheduledStartTime: "2023-12-09T09:00:00Z",
			};
			const result = await interpreter.evaluate(rule, visit);
			expect(result).toBe(true);
		});

		test("awards points when clocking in exactly on time", async () => {
			const visit = {
				id: "visit-2",
				clockInTime: "2023-12-09T09:00:00Z",
				scheduledStartTime: "2023-12-09T09:00:00Z",
			};
			const result = await interpreter.evaluate(rule, visit);
			expect(result).toBe(true);
		});

		test("does not award points when clocking in late (>15 mins)", async () => {
			const visit = {
				id: "visit-3",
				clockInTime: "2023-12-09T09:30:00Z",
				scheduledStartTime: "2023-12-09T09:00:00Z",
			};
			const result = await interpreter.evaluate(rule, visit);
			expect(result).toBe(false);
		});

		test("does not award points when clockInTime is null", async () => {
			const visit = {
				id: "visit-4",
				clockInTime: null,
				scheduledStartTime: "2023-12-09T09:00:00Z",
			};
			const result = await interpreter.evaluate(rule, visit);
			expect(result).toBe(false);
		});
	});

	describe("Use Case 3: Helpful Documentation (with mock LLM)", () => {
		const rule = and(
			exists("documentation"),
			llm("documentation", "Is this note helpful?", 0.7),
		);

		test("awards points when documentation is helpful (LLM score >= 0.7)", async () => {
			const mockLlm = async () => Promise.resolve(true); // Mock: always returns helpful
			const interpreterWithLlm = createInterpreter({ llm: mockLlm });

			const visit = {
				id: "visit-1",
				documentation:
					"Patient showed improvement. Administered medication as prescribed.",
			};
			const result = await interpreterWithLlm.evaluate(rule, visit);
			expect(result).toBe(true);
		});

		test("does not award points when documentation is not helpful (LLM score < 0.7)", async () => {
			const mockLlm = async () => Promise.resolve(false); // Mock: returns not helpful
			const interpreterWithLlm = createInterpreter({ llm: mockLlm });

			const visit = {
				id: "visit-2",
				documentation: "ok",
			};
			const result = await interpreterWithLlm.evaluate(rule, visit);
			expect(result).toBe(false);
		});

		test("does not award points when documentation is null", async () => {
			const mockLlm = async () => Promise.resolve(true);
			const interpreterWithLlm = createInterpreter({ llm: mockLlm });

			const visit = {
				id: "visit-3",
				documentation: null,
			};
			const result = await interpreterWithLlm.evaluate(rule, visit);
			expect(result).toBe(false);
		});
	});

	describe("Composite Rules", () => {
		test("combines multiple conditions for bonus points", async () => {
			const bonusRule = and(
				eq("correctClockInMethod", true),
				exists("clockInTime"),
				withinMinutes("clockInTime", "scheduledStartTime", 15),
			);

			const perfectVisit = {
				correctClockInMethod: true,
				clockInTime: "2023-12-09T09:00:00Z",
				scheduledStartTime: "2023-12-09T09:00:00Z",
			};

			const result = await interpreter.evaluate(bonusRule, perfectVisit);
			expect(result).toBe(true);
		});
	});
});

describe("Data.json Validation", () => {
	const interpreter = createInterpreter();

	test("can load and parse data.json", async () => {
		const data = await import("../data.json");
		expect(data.profiles).toBeDefined();
		expect(data.visits).toBeDefined();
		expect(Array.isArray(data.profiles)).toBe(true);
		expect(Array.isArray(data.visits)).toBe(true);
	});

	test("profiles have required fields", async () => {
		const data = await import("../data.json");
		const firstProfile = data.profiles[0];
		expect(firstProfile).toBeDefined();
		if (!firstProfile) {
			throw new Error("Expected at least one profile in data.json");
		}
		expect(firstProfile.id).toBeDefined();
		expect(firstProfile.name).toBeDefined();
		expect(typeof firstProfile.pointBalance).toBe("number");
	});

	test("visits have required fields", async () => {
		const data = await import("../data.json");
		const firstVisit = data.visits[0];
		expect(firstVisit).toBeDefined();
		if (!firstVisit) {
			throw new Error("Expected at least one visit in data.json");
		}
		expect(firstVisit.id).toBeDefined();
		expect(firstVisit.profileId).toBeDefined();
		expect(typeof firstVisit.correctClockInMethod).toBe("boolean");
	});

	test("can evaluate rules against real visit data", async () => {
		const data = await import("../data.json");
		const correctMethodRule = eq("correctClockInMethod", true);

		// Count how many visits use correct method
		let correctMethodCount = 0;
		for (const visit of data.visits.slice(0, 10)) {
			const matches = await interpreter.evaluate(correctMethodRule, visit);
			if (matches) correctMethodCount++;
		}

		// Should find some matches in the data
		expect(correctMethodCount).toBeGreaterThan(0);
	});
});
