import { employeesRoutes } from "./src/routes/employees";
import { eventsRoutes } from "./src/routes/events";
import { rulesRoutes } from "./src/routes/rules";

type RouteHandler = (req: Request) => Response | Promise<Response>;
type FlatRoutes = Record<string, RouteHandler>;

const corsHeaders = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
	"Access-Control-Allow-Headers": "Content-Type",
} as const;

const preflightResponse = () =>
	new Response(null, {
		headers: corsHeaders,
	});

const withCors = (handler: RouteHandler): RouteHandler => {
	return async (req: Request) => {
		if (req.method === "OPTIONS") return preflightResponse();
		const response = await handler(req);
		response.headers.set("Access-Control-Allow-Origin", corsHeaders["Access-Control-Allow-Origin"]);
		return response;
	};
};

const buildBunRoutes = (flat: FlatRoutes) => {
	const built: Record<string, Record<string, RouteHandler>> = {};

	for (const [key, handler] of Object.entries(flat)) {
		const [methodRaw, path] = key.split(" ");
		const method = methodRaw?.toUpperCase();
		if (!method || !path) continue;

		built[path] ??= {};
		built[path][method] = withCors(handler);
		built[path].OPTIONS ??= () => preflightResponse();
	}

	return built;
};

const flatRoutes: FlatRoutes = {
	...rulesRoutes,
	...eventsRoutes,
	...employeesRoutes,
};

const routes = {
	...buildBunRoutes(flatRoutes),
	"/health": {
		GET: withCors(() => Response.json({ status: "ok" })),
		OPTIONS: () => preflightResponse(),
	},
};

const server = Bun.serve({
	port: process.env.PORT ?? 3000,
	routes,
	async fetch(req) {
		if (req.method === "OPTIONS") return preflightResponse();
		const response = Response.json({ error: "Not found" }, { status: 404 });
		response.headers.set("Access-Control-Allow-Origin", corsHeaders["Access-Control-Allow-Origin"]);
		return response;
	},
	error(error) {
		console.error("Route error:", error);
		const response = Response.json(
			{
				error: error instanceof Error ? error.message : "Internal server error",
			},
			{ status: 500 },
		);
		response.headers.set("Access-Control-Allow-Origin", corsHeaders["Access-Control-Allow-Origin"]);
		return response;
	},
});

console.log(`🚀 Server running at http://localhost:${server.port}`);
