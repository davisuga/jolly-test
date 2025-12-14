import { db } from "../db/client";
import { createInterpreter } from "../dsl/interpreter";
import type { Condition } from "../dsl/types";
import { llmEvaluator } from "./mastra";

type LLMEvaluator = (
	content: string,
	prompt: string | undefined,
	threshold: number,
) => Promise<boolean>;

interface EngineOptions {
	llm?: LLMEvaluator;
}

export const createRewardEngine = (options: EngineOptions = {}) => {
	const interpreter = createInterpreter({ llm: options.llm ?? llmEvaluator });

	const processEvent = async (eventId: string) => {
		const event = await db.event.findUnique({
			where: { id: eventId },
			include: { employee: true },
		});

		if (!event) {
			throw new Error(`Event not found: ${eventId}`);
		}

		const rules = await db.rule.findMany({
			where: { eventType: event.type, active: true },
		});

		const grants: { ruleId: string; ruleName: string; points: number }[] = [];

		for (const rule of rules) {
			// Check if grant already exists (idempotency)
			const existingGrant = await db.rewardGrant.findUnique({
				where: { eventId_ruleId: { eventId: event.id, ruleId: rule.id } },
			});

			if (existingGrant) continue;

			// Evaluate condition
			const data = {
				...event,
				...(event.metadata as Record<string, unknown>),
			};

			const condition = rule.condition as Condition;
			const matches = await interpreter.evaluate(condition, data);

			if (matches) {
				// Award points in a transaction
				await db.$transaction([
					db.rewardGrant.create({
						data: {
							employeeId: event.employeeId,
							eventId: event.id,
							ruleId: rule.id,
							points: rule.points,
						},
					}),
					db.employee.update({
						where: { id: event.employeeId },
						data: { pointBalance: { increment: rule.points } },
					}),
				]);

				grants.push({
					ruleId: rule.id,
					ruleName: rule.name,
					points: rule.points,
				});
			}
		}

		return { eventId, employeeId: event.employeeId, grants };
	};

	const processEvents = async (eventIds: string[]) => {
		const results = [];
		for (const eventId of eventIds) {
			const result = await processEvent(eventId);
			results.push(result);
		}
		return results;
	};

	return { processEvent, processEvents };
};

export const defaultEngine = createRewardEngine();
