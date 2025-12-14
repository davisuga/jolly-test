import { Agent } from "@mastra/core/agent";
import { openai } from "@ai-sdk/openai";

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
- Is unprofessional

Respond with ONLY "true" if the note is helpful, or "false" if not helpful.`,
	model: openai("gpt-4o-mini"),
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

		try {
			const response = await documentationEvaluator.generate([
				{
					role: "user",
					content: `${userPrompt}\n\nNote to evaluate: "${content}"`,
				},
			]);

			const answer = response.text.toLowerCase().trim();
			return answer === "true" || answer.includes("true");
		} catch (error) {
			console.error("LLM evaluation error:", error);
			return false;
		}
	};
};

export const llmEvaluator = createLLMEvaluator();
