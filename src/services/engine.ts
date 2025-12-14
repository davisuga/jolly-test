import { db } from "../db/client";
import { createInterpreter } from "../dsl/interpreter";
import type { Condition } from "../dsl/types";
import { llmEvaluator } from "./mastra";
import { createLogger } from "../lib/logger";

const log = createLogger("engine");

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
		log.debug({ eventId }, "Processing event");

		const event = await db.event.findUnique({
			where: { id: eventId },
			include: { employee: true },
		});

		if (!event) {
			log.warn({ eventId }, "Event not found");
			throw new Error(`Event not found: ${eventId}`);
		}

		const rules = await db.rule.findMany({
			where: { eventType: event.type, active: true },
		});

		log.debug({ eventId, eventType: event.type, ruleCount: rules.length }, "Found matching rules");

		const grants: { ruleId: string; ruleName: string; points: number }[] = [];

		for (const rule of rules) {
			const existingGrant = await db.rewardGrant.findUnique({
				where: { eventId_ruleId: { eventId: event.id, ruleId: rule.id } },
			});

			if (existingGrant) {
				log.debug({ eventId, ruleId: rule.id }, "Grant already exists, skipping");
				continue;
			}

			const data = {
				...event,
				...(event.metadata as Record<string, unknown>),
			};

			const condition = rule.condition as Condition;
			const matches = await interpreter.evaluate(condition, data);

			log.debug({ eventId, ruleId: rule.id, ruleName: rule.name, matches }, "Rule evaluated");

			if (matches) {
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

				log.info({ eventId, ruleId: rule.id, points: rule.points }, "Reward granted");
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
