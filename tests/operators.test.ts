import { describe, expect, test } from "bun:test";
import { createInterpreter } from "../src/dsl/interpreter";
import {
	after,
	and,
	before,
	contains,
	eq,
	exists,
	getEvaluator,
	gt,
	gte,
	hasEvaluator,
	lt,
	lte,
	ne,
	not,
	or,
	withinMinutes,
} from "../src/dsl/operators";

describe("DSL Operators", () => {
	const interpreter = createInterpreter();

	describe("eq operator", () => {
		test("matches equal string values", async () => {
			const condition = eq("name", "Alice");
			const result = await interpreter.evaluate(condition, { name: "Alice" });
			expect(result).toBe(true);
		});

		test("rejects unequal values", async () => {
			const condition = eq("name", "Alice");
			const result = await interpreter.evaluate(condition, { name: "Bob" });
			expect(result).toBe(false);
		});

		test("matches equal boolean values", async () => {
			const condition = eq("correctClockInMethod", true);
			const result = await interpreter.evaluate(condition, {
				correctClockInMethod: true,
			});
			expect(result).toBe(true);
		});

		test("handles nested fields", async () => {
			const condition = eq("metadata.status", "active");
			const result = await interpreter.evaluate(condition, {
				metadata: { status: "active" },
			});
			expect(result).toBe(true);
		});
	});

	describe("ne operator", () => {
		test("matches unequal values", async () => {
			const condition = ne("status", "inactive");
			const result = await interpreter.evaluate(condition, {
				status: "active",
			});
			expect(result).toBe(true);
		});
	});

	describe("gt operator", () => {
		test("matches greater values", async () => {
			const condition = gt("points", 100);
			const result = await interpreter.evaluate(condition, { points: 150 });
			expect(result).toBe(true);
		});

		test("rejects equal values", async () => {
			const condition = gt("points", 100);
			const result = await interpreter.evaluate(condition, { points: 100 });
			expect(result).toBe(false);
		});
	});

	describe("gte operator", () => {
		test("matches equal values", async () => {
			const condition = gte("points", 100);
			const result = await interpreter.evaluate(condition, { points: 100 });
			expect(result).toBe(true);
		});
	});

	describe("lt operator", () => {
		test("matches lesser values", async () => {
			const condition = lt("points", 100);
			const result = await interpreter.evaluate(condition, { points: 50 });
			expect(result).toBe(true);
		});
	});

	describe("lte operator", () => {
		test("matches equal values", async () => {
			const condition = lte("points", 100);
			const result = await interpreter.evaluate(condition, { points: 100 });
			expect(result).toBe(true);
		});
	});

	describe("exists operator", () => {
		test("returns true for existing field", async () => {
			const condition = exists("documentation");
			const result = await interpreter.evaluate(condition, {
				documentation: "Some notes",
			});
			expect(result).toBe(true);
		});

		test("returns false for null field", async () => {
			const condition = exists("documentation");
			const result = await interpreter.evaluate(condition, {
				documentation: null,
			});
			expect(result).toBe(false);
		});

		test("returns false for undefined field", async () => {
			const condition = exists("documentation");
			const result = await interpreter.evaluate(condition, {});
			expect(result).toBe(false);
		});
	});

	describe("contains operator", () => {
		test("matches substring", async () => {
			const condition = contains("note", "important");
			const result = await interpreter.evaluate(condition, {
				note: "This is important info",
			});
			expect(result).toBe(true);
		});
	});

	describe("within_minutes operator", () => {
		test("matches times within range", async () => {
			const condition = withinMinutes("clockInTime", "scheduledStartTime", 15);
			const result = await interpreter.evaluate(condition, {
				clockInTime: "2023-12-09T09:05:00Z",
				scheduledStartTime: "2023-12-09T09:00:00Z",
			});
			expect(result).toBe(true);
		});

		test("rejects times outside range", async () => {
			const condition = withinMinutes("clockInTime", "scheduledStartTime", 15);
			const result = await interpreter.evaluate(condition, {
				clockInTime: "2023-12-09T09:30:00Z",
				scheduledStartTime: "2023-12-09T09:00:00Z",
			});
			expect(result).toBe(false);
		});
	});

	describe("before operator", () => {
		test("matches earlier times", async () => {
			const condition = before("clockInTime", "scheduledStartTime");
			const result = await interpreter.evaluate(condition, {
				clockInTime: "2023-12-09T08:55:00Z",
				scheduledStartTime: "2023-12-09T09:00:00Z",
			});
			expect(result).toBe(true);
		});
	});

	describe("after operator", () => {
		test("matches later times", async () => {
			const condition = after("clockOutTime", "scheduledEndTime");
			const result = await interpreter.evaluate(condition, {
				clockOutTime: "2023-12-09T18:05:00Z",
				scheduledEndTime: "2023-12-09T18:00:00Z",
			});
			expect(result).toBe(true);
		});
	});

	describe("and operator", () => {
		test("returns true when all conditions match", async () => {
			const condition = and(eq("status", "active"), gt("points", 50));
			const result = await interpreter.evaluate(condition, {
				status: "active",
				points: 100,
			});
			expect(result).toBe(true);
		});

		test("returns false when any condition fails", async () => {
			const condition = and(eq("status", "active"), gt("points", 50));
			const result = await interpreter.evaluate(condition, {
				status: "active",
				points: 30,
			});
			expect(result).toBe(false);
		});
	});

	describe("or operator", () => {
		test("returns true when any condition matches", async () => {
			const condition = or(eq("status", "active"), eq("status", "pending"));
			const result = await interpreter.evaluate(condition, {
				status: "pending",
			});
			expect(result).toBe(true);
		});

		test("returns false when no conditions match", async () => {
			const condition = or(eq("status", "active"), eq("status", "pending"));
			const result = await interpreter.evaluate(condition, {
				status: "inactive",
			});
			expect(result).toBe(false);
		});
	});

	describe("not operator", () => {
		test("negates true to false", async () => {
			const condition = not(eq("status", "inactive"));
			const result = await interpreter.evaluate(condition, {
				status: "active",
			});
			expect(result).toBe(true);
		});

		test("negates false to true", async () => {
			const condition = not(eq("status", "active"));
			const result = await interpreter.evaluate(condition, {
				status: "active",
			});
			expect(result).toBe(false);
		});
	});

	describe("getEvaluator and hasEvaluator", () => {
		test("hasEvaluator returns true for known operators", () => {
			expect(hasEvaluator("eq")).toBe(true);
			expect(hasEvaluator("and")).toBe(true);
			expect(hasEvaluator("llm")).toBe(true);
		});

		test("hasEvaluator returns false for unknown operators", () => {
			expect(hasEvaluator("unknown")).toBe(false);
		});

		test("getEvaluator returns function for known operators", () => {
			expect(typeof getEvaluator("eq")).toBe("function");
		});

		test("getEvaluator returns undefined for unknown operators", () => {
			expect(getEvaluator("unknown")).toBe(undefined);
		});
	});
});
