export interface EvalContext {
	data: Record<string, unknown>;
	getField: (path: string) => unknown;
	evaluate: (condition: Condition) => Promise<boolean>;
	llm?: (
		content: string,
		prompt: string | undefined,
		threshold: number,
	) => Promise<boolean>;
}

export interface Condition {
	readonly type: string;
	readonly [key: string]: unknown;
}

export type Evaluator = (
	condition: Condition,
	ctx: EvalContext,
) => boolean | Promise<boolean>;
