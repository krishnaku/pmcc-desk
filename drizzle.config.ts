const config = {
  dialect: "sqlite" as const,
  schema: "./src/infrastructure/db/schema.ts",
  out: "./drizzle",
};

export default config;
