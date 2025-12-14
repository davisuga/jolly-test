import { getField } from "./field-accessor";
import { getEvaluator, hasEvaluator } from "./operators";
import type { Condition, EvalContext } from "./types";

interface InterpreterOptions {
	llm?: (
		content: string,
		prompt: string | undefined,
		threshold: number,
	) => Promise<boolean>;
}

export const createInterpreter = (options: InterpreterOptions = {}) => {
	const evaluate = async (
		condition: Condition,
		data: Record<string, unknown>,
	): Promise<boolean> => {
		const ctx: EvalContext = {
			data,
			getField: (path: string) => getField(data, path),
			evaluate: (c: Condition) => evaluate(c, data),
			llm: options.llm,
		};

		if (!hasEvaluator(condition.type)) {
			throw new Error(`Unknown operator: ${condition.type}`);
		}

		const evaluator = getEvaluator(condition.type);
		if (!evaluator) {
			throw new Error(`Unknown operator: ${condition.type}`);
		}

		return evaluator(condition, ctx);
	};

	return { evaluate };
};

export const defaultInterpreter = createInterpreter();
