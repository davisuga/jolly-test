import { z } from "zod";
import { db } from "../db/client";
import { createInterpreter } from "../dsl/interpreter";
import { llmEvaluator } from "../services/mastra";
import { createLogger } from "../lib/logger";

const log = createLogger("rules");

const CreateRuleSchema = z.object({
	name: z.string().min(1),
	eventType: z.string().min(1),
	condition: z.record(z.string(), z.unknown()),
	points: z.number().int().positive(),
	active: z.boolean().default(true),
});

const UpdateRuleSchema = CreateRuleSchema.partial();

export const rulesRoutes = {
	"GET /api/rules": async () => {
		const rules = await db.rule.findMany({
			orderBy: { name: "asc" },
		});
		return Response.json(rules);
	},

	"GET /api/rules/:id": async (req: Request) => {
		const url = new URL(req.url);
		const id = url.pathname.split("/").pop();

		const rule = await db.rule.findUnique({ where: { id } });
		if (!rule) {
			return Response.json({ error: "Rule not found" }, { status: 404 });
		}
		return Response.json(rule);
	},

	"POST /api/rules": async (req: Request) => {
		const body = await req.json();
		const parsed = CreateRuleSchema.safeParse(body);

		if (!parsed.success) {
			return Response.json({ error: parsed.error.format() }, { status: 400 });
		}

		const rule = await db.rule.create({
			data: {
				name: parsed.data.name,
				eventType: parsed.data.eventType,
				condition: JSON.parse(JSON.stringify(parsed.data.condition)),
				points: parsed.data.points,
				active: parsed.data.active,
			},
		});

		return Response.json(rule, { status: 201 });
	},

	"PATCH /api/rules/:id": async (req: Request) => {
		const url = new URL(req.url);
		const id = url.pathname.split("/").pop();
		const body = await req.json();
		const parsed = UpdateRuleSchema.safeParse(body);

		if (!parsed.success) {
			return Response.json({ error: parsed.error.format() }, { status: 400 });
		}

		const updateData: Record<string, unknown> = {};
		if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
		if (parsed.data.eventType !== undefined)
			updateData.eventType = parsed.data.eventType;
		if (parsed.data.condition !== undefined)
			updateData.condition = JSON.parse(JSON.stringify(parsed.data.condition));
		if (parsed.data.points !== undefined)
			updateData.points = parsed.data.points;
		if (parsed.data.active !== undefined)
			updateData.active = parsed.data.active;

		const rule = await db.rule.update({
			where: { id },
			data: updateData,
		});

		return Response.json(rule);
	},

	"DELETE /api/rules/:id": async (req: Request) => {
		const url = new URL(req.url);
		const id = url.pathname.split("/").pop();

		await db.rule.delete({ where: { id } });
		return new Response(null, { status: 204 });
	},

	"POST /api/rules/test": async (req: Request) => {
		const TestSchema = z.object({
			condition: z.record(z.string(), z.unknown()),
			event: z.record(z.string(), z.unknown()),
		});

		const body = await req.json();
		const parsed = TestSchema.safeParse(body);

		if (!parsed.success) {
			log.warn({ errors: parsed.error.format() }, "Invalid test request");
			return Response.json({ error: parsed.error.format() }, { status: 400 });
		}

		const interpreter = createInterpreter({ llm: llmEvaluator });

		log.debug({ conditionType: parsed.data.condition.type }, "Testing rule");

		try {
			const result = await interpreter.evaluate(
				parsed.data.condition as Parameters<typeof interpreter.evaluate>[0],
				parsed.data.event,
			);

			log.debug({ result }, "Rule test complete");

			return Response.json({
				success: true,
				result,
				condition: parsed.data.condition,
				event: parsed.data.event,
			});
		} catch (error) {
			const errorMsg = error instanceof Error ? error.message : "Unknown error";
			log.error({ error: errorMsg }, "Rule test failed");

			return Response.json(
				{
					success: false,
					error: errorMsg,
					condition: parsed.data.condition,
					event: parsed.data.event,
				},
				{ status: 400 },
			);
		}
	},
};
