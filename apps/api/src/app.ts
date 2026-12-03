import { Hono } from "hono";

const app = new Hono();

app.get("/", (context) =>
  context.json({
    name: "NEURON API",
    tagline: "One memory. Every intelligence.",
    status: "foundation"
  })
);

app.get("/health", (context) =>
  context.json({
    ok: true,
    service: "neuron-api",
    version: "0.1.0",
    timestamp: new Date().toISOString()
  })
);

app.get("/v1/capabilities", (context) =>
  context.json({
    apiVersion: "v1",
    phase: "foundation",
    capabilities: {
      memoryCapture: false,
      memoryRetrieval: false,
      encryptedSync: false,
      providerIntegrations: []
    },
    note: "The API foundation is running. Memory capture, encryption, and provider integrations are not implemented yet."
  })
);

app.notFound((context) =>
  context.json(
    {
      error: {
        code: "NOT_FOUND",
        message: "The requested API route does not exist."
      }
    },
    404
  )
);

app.onError((error, context) => {
  // Do not log request bodies, memory content, credentials, or headers here.
  console.error("Unhandled API error", {
    name: error.name,
    message: error.message
  });

  return context.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred."
      }
    },
    500
  );
});

export { app };
export type AppType = typeof app;
