# Codex implementation instructions
Read PRD.md and SRS.md completely before changing code. Treat them as requirements; SRS governs technical implementation, PRD governs scope. If they conflict, document the conflict and ask when it affects security, money or business policy.

1. Inspect existing repository; preserve unrelated user changes. If empty, scaffold npm workspaces with React/TypeScript/Vite and Node/Express/TypeScript. Create a milestone plan and requirements traceability checklist.
2. Implement in vertical slices: foundation and design system; catalog; authentication; cart/checkout/inventory; admin fulfillment; reporting/content/notifications; testing and deployment. Complete Must requirements first. Implement Should requirements only after core flows pass.
3. Use realistic clearly labeled demo data and placeholder images; no invented live credentials, policies or provider claims. Use COD as working MVP payment method. Keep online payment behind disabled feature flag until a real provider is approved.
4. After each slice run relevant lint/typecheck/tests; fix failures. Use actual MongoDB transactions and concurrency tests. Do not substitute mocks for core persistence. Do not run destructive commands, deploy, spend money or modify production resources without approval.
5. Maintain README, .env.example, OpenAPI and implementation checklist. Provide exact Ubuntu commands for setup. Never commit secrets. If tools or network prevent verification, state what was not run.
6. Final report: implemented features, changed files, setup commands, test results, known limitations and owner decisions needed. Do not call the project production-ready until the release criteria in SRS are met.
