import { Agent } from "@mastra/core/agent";
import { createCerebras } from "@ai-sdk/cerebras";
import { z } from "zod";
import { createLogger } from "../lib/logger";

const log = createLogger("llm");

const cerebras = createCerebras({
	apiKey: process.env.CEREBRAS_API_KEY,
});

const EvaluationResultSchema = z.object({
	result: z.boolean(),
	reason: z.string(),
});

const documentationEvaluator = new Agent({
	name: "Documentation Evaluator",
	instructions: `You are a documentation quality evaluator for employee clock-in notes.
Your job is to determine if a clock-in note is helpful, specific, and professional.

A HELPFUL note:
- Contains specific, actionable information
- Describes what was done or observed
- Is professional in tone
- Provides context that would be useful for others

A NOT HELPFUL note:
- Is too vague or generic (e.g., "ok", "done", "good")
- Contains only a single word or very short phrase
- Lacks any meaningful information
- Is unprofessional`,
	model: cerebras("llama3.1-8b"),
});

export type LLMEvaluator = (
	content: string,
	prompt: string | undefined,
	threshold: number,
) => Promise<boolean>;

export const createLLMEvaluator = (): LLMEvaluator => {
	return async (
		content: string,
		prompt: string | undefined,
		_threshold: number,
	): Promise<boolean> => {
		const userPrompt =
			prompt ?? "Is this clock-in note helpful, specific, and professional?";

		log.debug({ contentLength: content.length, prompt: userPrompt }, "LLM evaluation started");

		try {
			const response = await documentationEvaluator.generate(
				[
					{
						role: "user",
						content: `${userPrompt}\n\nNote to evaluate: "${content}"`,
					},
				],
				{
					output: EvaluationResultSchema,
				},
			);

			const { result, reason } = response.object;
			log.debug({ result, reason }, "LLM evaluation complete");
			return result;
		} catch (error) {
			log.error({ error: error instanceof Error ? error.message : "Unknown" }, "LLM evaluation failed");
			return false;
		}
	};
};

export const llmEvaluator = createLLMEvaluator();
