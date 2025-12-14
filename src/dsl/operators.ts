import { z } from "zod";
import { getField } from "./field-accessor";
import type { Condition, EvalContext, Evaluator } from "./types";

const ConditionSchema: z.ZodType<Condition> = z.lazy(() =>
	z.object({ type: z.string() }).passthrough(),
);

// ═══════════════════════════════════════════════════════════════════════════
// ADD NEW OPERATORS HERE — schema, evaluator, and builder ALL IN ONE PLACE
// To add a new operator:
// 1. Add schema
// 2. Add evaluator function
// 3. Add builder export
// ═══════════════════════════════════════════════════════════════════════════

const schemas = {
	eq: z.object({ field: z.string(), value: z.unknown() }),
	ne: z.object({ field: z.string(), value: z.unknown() }),
	gt: z.object({ field: z.string(), value: z.number() }),
	gte: z.object({ field: z.string(), value: z.number() }),
	lt: z.object({ field: z.string(), value: z.number() }),
	lte: z.object({ field: z.string(), value: z.number() }),
	exists: z.object({ field: z.string() }),
	contains: z.object({ field: z.string(), value: z.string() }),
	within_minutes: z.object({
		field: z.string(),
		target: z.string(),
		minutes: z.number(),
	}),
	before: z.object({ field: z.string(), target: z.string() }),
	after: z.object({ field: z.string(), target: z.string() }),
	and: z.object({ conditions: z.array(ConditionSchema) }),
	or: z.object({ conditions: z.array(ConditionSchema) }),
	not: z.object({ condition: ConditionSchema }),
	llm: z.object({
		field: z.string(),
		prompt: z.string().optional(),
		threshold: z.number().min(0).max(1).default(0.7),
	}),
};

type Schemas = typeof schemas;

const evaluateFns: {
	[K in keyof Schemas]: (
		p: z.infer<Schemas[K]>,
		ctx: EvalContext,
	) => boolean | Promise<boolean>;
} = {
	eq: (p, ctx) => getField(ctx.data, p.field) === p.value,
	ne: (p, ctx) => getField(ctx.data, p.field) !== p.value,
	gt: (p, ctx) => Number(getField(ctx.data, p.field)) > p.value,
	gte: (p, ctx) => Number(getField(ctx.data, p.field)) >= p.value,
	lt: (p, ctx) => Number(getField(ctx.data, p.field)) < p.value,
	lte: (p, ctx) => Number(getField(ctx.data, p.field)) <= p.value,
	exists: (p, ctx) => {
		const val = getField(ctx.data, p.field);
		return val !== undefined && val !== null;
	},
	contains: (p, ctx) =>
		String(getField(ctx.data, p.field) ?? "").includes(p.value),
	within_minutes: (p, ctx) => {
		const fieldValue = getField(ctx.data, p.field);
		const targetValue = getField(ctx.data, p.target);
		if (!fieldValue || !targetValue) return false;
		const fieldDate = new Date(String(fieldValue));
		const targetDate = new Date(String(targetValue));
		const diffMs = Math.abs(fieldDate.getTime() - targetDate.getTime());
		return diffMs / (1000 * 60) <= p.minutes;
	},
	before: (p, ctx) => {
		const fieldValue = getField(ctx.data, p.field);
		const targetValue = getField(ctx.data, p.target);
		if (!fieldValue || !targetValue) return false;
		return new Date(String(fieldValue)) < new Date(String(targetValue));
	},
	after: (p, ctx) => {
		const fieldValue = getField(ctx.data, p.field);
		const targetValue = getField(ctx.data, p.target);
		if (!fieldValue || !targetValue) return false;
		return new Date(String(fieldValue)) > new Date(String(targetValue));
	},
	and: async (p, ctx) => {
		for (const c of p.conditions) {
			if (!(await ctx.evaluate(c))) return false;
		}
		return true;
	},
	or: async (p, ctx) => {
		for (const c of p.conditions) {
			if (await ctx.evaluate(c)) return true;
		}
		return false;
	},
	not: async (p, ctx) => !(await ctx.evaluate(p.condition)),
	llm: async (p, ctx) => {
		if (!ctx.llm) throw new Error("LLM evaluator not provided in context");
		const content = getField(ctx.data, p.field);
		if (!content || typeof content !== "string") return false;
		return ctx.llm(content, p.prompt, p.threshold);
	},
};

// ═══════════════════════════════════════════════════════════════════════════
// Interpreter exports
// ═══════════════════════════════════════════════════════════════════════════

const evaluatorMap: Record<string, Evaluator> = {
	eq: (c, ctx) => evaluateFns.eq(schemas.eq.parse(c), ctx),
	ne: (c, ctx) => evaluateFns.ne(schemas.ne.parse(c), ctx),
	gt: (c, ctx) => evaluateFns.gt(schemas.gt.parse(c), ctx),
	gte: (c, ctx) => evaluateFns.gte(schemas.gte.parse(c), ctx),
	lt: (c, ctx) => evaluateFns.lt(schemas.lt.parse(c), ctx),
	lte: (c, ctx) => evaluateFns.lte(schemas.lte.parse(c), ctx),
	exists: (c, ctx) => evaluateFns.exists(schemas.exists.parse(c), ctx),
	contains: (c, ctx) => evaluateFns.contains(schemas.contains.parse(c), ctx),
	within_minutes: (c, ctx) =>
		evaluateFns.within_minutes(schemas.within_minutes.parse(c), ctx),
	before: (c, ctx) => evaluateFns.before(schemas.before.parse(c), ctx),
	after: (c, ctx) => evaluateFns.after(schemas.after.parse(c), ctx),
	and: (c, ctx) => evaluateFns.and(schemas.and.parse(c), ctx),
	or: (c, ctx) => evaluateFns.or(schemas.or.parse(c), ctx),
	not: (c, ctx) => evaluateFns.not(schemas.not.parse(c), ctx),
	llm: (c, ctx) => evaluateFns.llm(schemas.llm.parse(c), ctx),
};

export const getEvaluator = (type: string): Evaluator | undefined =>
	evaluatorMap[type];

export const hasEvaluator = (type: string): boolean => type in evaluatorMap;

// ═══════════════════════════════════════════════════════════════════════════
// Builder exports — each creates a Condition object
// ═══════════════════════════════════════════════════════════════════════════

export const eq = (field: string, value: unknown): Condition => ({
	type: "eq",
	field,
	value,
});
export const ne = (field: string, value: unknown): Condition => ({
	type: "ne",
	field,
	value,
});
export const gt = (field: string, value: number): Condition => ({
	type: "gt",
	field,
	value,
});
export const gte = (field: string, value: number): Condition => ({
	type: "gte",
	field,
	value,
});
export const lt = (field: string, value: number): Condition => ({
	type: "lt",
	field,
	value,
});
export const lte = (field: string, value: number): Condition => ({
	type: "lte",
	field,
	value,
});
export const exists = (field: string): Condition => ({ type: "exists", field });
export const contains = (field: string, value: string): Condition => ({
	type: "contains",
	field,
	value,
});
export const withinMinutes = (
	field: string,
	target: string,
	minutes: number,
): Condition => ({ type: "within_minutes", field, target, minutes });
export const before = (field: string, target: string): Condition => ({
	type: "before",
	field,
	target,
});
export const after = (field: string, target: string): Condition => ({
	type: "after",
	field,
	target,
});
export const and = (...conditions: Condition[]): Condition => ({
	type: "and",
	conditions,
});
export const or = (...conditions: Condition[]): Condition => ({
	type: "or",
	conditions,
});
export const not = (condition: Condition): Condition => ({
	type: "not",
	condition,
});

export const llm = (
	field: string,
	prompt?: string,
	threshold = 0.7,
): Condition => ({ type: "llm", field, prompt, threshold });

// Derived builders (composition only — no new evaluator needed)
export const oneOf = (field: string, values: unknown[]): Condition =>
	or(...values.map((v) => eq(field, v)));
export const between = (field: string, min: number, max: number): Condition =>
	and(gte(field, min), lte(field, max));
